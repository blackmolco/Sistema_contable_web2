const { Router } = require('express');
const { prisma, logger, auditLog } = require('../shared');
const { authenticateToken } = require('../middlewares/authenticate');
const { validate } = require('../middlewares/validate');
const { parsePagination, paginatedResponse } = require('../middlewares/pagination');
const { z } = require('zod');
const rateLimit = require('express-rate-limit');
const { exigirAccesoEmpresa } = require('../middlewares/empresaAccess');
const { exigirPeriodosAbiertos, exigirSinComprobante, camposCambiados, fechaDePeriodo } = require('../services/reglasContables');

// Marcar como pagado no altera los libros; cambiar estos si.
const CAMPOS_CONTABLES = ['rut', 'nombre', 'periodo', 'montoBruto', 'retencion', 'montoLiquido'];

const router = Router();
const writeLimiter = rateLimit({
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
    max: parseInt(process.env.RATE_LIMIT_WRITE_MAX) || 500,
    message: { error: 'Limite de operaciones alcanzado' },
});

const honorarioCreateSchema = z.object({
    id: z.string().uuid().optional(),
    rut: z.string().min(9).max(12),
    nombre: z.string().min(2).max(200),
    direccion: z.string().max(300).optional().nullable(),
    periodo: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
    montoBruto: z.number().positive(),
    retencion: z.number().min(0),
    montoLiquido: z.number().positive(),
    fechaPago: z.string().date().optional().nullable(),
    estado: z.enum(['pendiente', 'pagado', 'anulado']).default('pendiente'),
    empresaId: z.string().uuid().optional().nullable(),
});

router.get('/', authenticateToken, async (req, res) => {
    try {
        const { page, limit, offset } = parsePagination(req);
        const empresaId = req.query.empresaId || req.usuario.empresaId || null;
        const { periodo, estado } = req.query;
        if (!exigirAccesoEmpresa(req, res, empresaId)) return;
        const where = {};
        if (empresaId) where.empresaId = empresaId;
        if (periodo) where.periodo = periodo;
        if (estado) where.estado = estado;
        const [total, honorarios] = await Promise.all([
            prisma.honorario.count({ where }),
            prisma.honorario.findMany({ where, orderBy: [{ periodo: 'desc' }], skip: offset, take: limit }),
        ]);
        res.json(paginatedResponse(honorarios, total, page, limit));
    } catch (err) {
        logger.error({ err }, 'Error obteniendo honorarios');
        res.status(500).json({ error: 'Error al obtener honorarios' });
    }
});

router.post('/', authenticateToken, writeLimiter, validate(honorarioCreateSchema), async (req, res) => {
    try {
        const { id, ...rest } = req.body;
        if (!exigirAccesoEmpresa(req, res, rest.empresaId)) return;
        const data = { ...rest, fechaPago: rest.fechaPago ? new Date(rest.fechaPago) : null };
        // No es un upsert: honorarios.js no tiene una clave natural propia
        // (esa la maneja el flujo de Ingreso de Documentos, via
        // claveImportacion). Antes se hacia upsert por el id que manda el
        // cliente — si ese id ya era el de un honorario de OTRA empresa, la
        // llamada lo actualizaba directo con los datos nuevos (incluido su
        // empresaId), aunque exigirAccesoEmpresa ya hubiera validado al
        // llamante contra la empresa que EL mando, no contra la dueña real
        // de esa fila. Se crea siempre una fila nueva; el id del cliente
        // solo se respeta si esta libre.
        const idOcupado = id ? await prisma.honorario.findUnique({ where: { id }, select: { id: true } }) : null;
        const honorarioId = (id && !idOcupado) ? id : require('crypto').randomUUID();
        await exigirPeriodosAbiertos(prisma, data.empresaId, [fechaDePeriodo(data.periodo)]);
        const honorario = await prisma.honorario.create({ data: { id: honorarioId, ...data } });
        await auditLog(req.usuario.id, 'CREAR', 'Honorario', honorario.id, req.body, req.ip, req.headers['user-agent']);
        res.status(201).json(honorario);
    } catch (err) {
        if (err.status) return res.status(err.status).json({ error: err.message });
        logger.error({ err }, 'Error creando honorario');
        res.status(500).json({ error: 'Error al crear honorario' });
    }
});

router.put('/:id', authenticateToken, writeLimiter, validate(honorarioCreateSchema.partial()), async (req, res) => {
    try {
        const actual = await prisma.honorario.findUnique({ where: { id: req.params.id } });
        if (!actual) return res.status(404).json({ error: 'Honorario no encontrado' });
        if (!exigirAccesoEmpresa(req, res, actual.empresaId)) return;
        const data = { ...req.body };
        if ('empresaId' in data && data.empresaId !== actual.empresaId) return res.status(400).json({ error: 'No se puede cambiar la empresa de un honorario' });
        delete data.empresaId;
        if (data.fechaPago) data.fechaPago = new Date(data.fechaPago);
        const cambios = camposCambiados(actual, data, CAMPOS_CONTABLES);
        const cambiaAnulacion = data.estado !== undefined && (data.estado === 'anulado') !== (actual.estado === 'anulado');
        if (cambios.length || cambiaAnulacion) {
            await exigirSinComprobante(prisma, actual.asientoId, 'El honorario');
            await exigirPeriodosAbiertos(prisma, actual.empresaId, [fechaDePeriodo(actual.periodo), fechaDePeriodo(data.periodo)]);
        }
        const honorario = await prisma.honorario.update({ where: { id: req.params.id }, data });
        await auditLog(req.usuario.id, 'ACTUALIZAR', 'Honorario', honorario.id, req.body, req.ip, req.headers['user-agent']);
        res.json(honorario);
    } catch (err) {
        if (err.status) return res.status(err.status).json({ error: err.message });
        logger.error({ err }, 'Error actualizando honorario');
        res.status(500).json({ error: 'Error al actualizar honorario' });
    }
});

router.delete('/:id', authenticateToken, writeLimiter, async (req, res) => {
    try {
        const actual = await prisma.honorario.findUnique({ where: { id: req.params.id }, select: { empresaId: true, asientoId: true, periodo: true } });
        if (!actual) return res.status(404).json({ error: 'Honorario no encontrado' });
        if (!exigirAccesoEmpresa(req, res, actual.empresaId)) return;
        await exigirSinComprobante(prisma, actual.asientoId, 'El honorario');
        await exigirPeriodosAbiertos(prisma, actual.empresaId, [fechaDePeriodo(actual.periodo)]);
        await prisma.honorario.delete({ where: { id: req.params.id } });
        await auditLog(req.usuario.id, 'ELIMINAR', 'Honorario', req.params.id, {}, req.ip, req.headers['user-agent']);
        res.json({ message: 'Honorario eliminado' });
    } catch (err) {
        if (err.status) return res.status(err.status).json({ error: err.message });
        logger.error({ err }, 'Error eliminando honorario');
        res.status(500).json({ error: 'Error al eliminar honorario' });
    }
});

module.exports = router;

