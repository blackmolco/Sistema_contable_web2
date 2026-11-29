const { Router } = require('express');
const { prisma, logger, auditLog } = require('../shared');
const { authenticateToken } = require('../middlewares/authenticate');
const { validate } = require('../middlewares/validate');
const { parsePagination, paginatedResponse } = require('../middlewares/pagination');
const { z } = require('zod');
const rateLimit = require('express-rate-limit');
const { exigirAccesoEmpresa } = require('../middlewares/empresaAccess');

const router = Router();
const writeLimiter = rateLimit({
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
    max: parseInt(process.env.RATE_LIMIT_WRITE_MAX) || 500,
    message: { error: 'Limite de operaciones alcanzado' },
});

const tesoreriaSchema = z.object({
    fecha: z.string().date(),
    tipo: z.enum(['entrada', 'salida']),
    categoria: z.string().max(100),
    descripcion: z.string().max(500),
    monto: z.number().positive(),
    origen: z.enum(['factura', 'honorario', 'arriendo', 'sueldo', 'proveedor', 'impuesto', 'otro']),
    estado: z.enum(['proyectado', 'confirmado', 'realizado']).default('proyectado'),
    empresaId: z.string().uuid().optional().nullable(),
});

router.get('/', authenticateToken, async (req, res) => {
    try {
        const { page, limit, offset } = parsePagination(req);
        const { tipo, estado, desde, hasta } = req.query;
        const empresaId = req.query.empresaId || req.usuario.empresaId || null;
        if (!exigirAccesoEmpresa(req, res, empresaId)) return;
        const where = { empresaId };
        if (tipo) where.tipo = tipo;
        if (estado) where.estado = estado;
        if (desde || hasta) {
            where.fecha = {};
            if (desde) where.fecha.gte = new Date(desde);
            if (hasta) where.fecha.lte = new Date(hasta);
        }
        const [total, movimientos] = await Promise.all([
            prisma.tesoreriaMovimiento.count({ where }),
            prisma.tesoreriaMovimiento.findMany({ where, orderBy: [{ fecha: 'desc' }], skip: offset, take: limit }),
        ]);
        res.json(paginatedResponse(movimientos, total, page, limit));
    } catch (err) {
        logger.error({ err }, 'Error obteniendo tesoreria');
        res.status(500).json({ error: 'Error al obtener movimientos de tesoreria' });
    }
});

router.post('/', authenticateToken, writeLimiter, validate(tesoreriaSchema), async (req, res) => {
    try {
        if (!exigirAccesoEmpresa(req, res, req.body.empresaId)) return;
        const mov = await prisma.tesoreriaMovimiento.create({ data: { ...req.body, fecha: new Date(req.body.fecha) } });
        await auditLog(req.usuario.id, 'CREAR', 'TesoreriaMovimiento', mov.id, req.body, req.ip, req.headers['user-agent']);
        res.status(201).json(mov);
    } catch (err) {
        logger.error({ err }, 'Error creando movimiento tesoreria');
        res.status(500).json({ error: 'Error al crear movimiento' });
    }
});

const saldoSchema = z.object({ empresaId: z.string().min(1), saldoInicial: z.number().min(-1e14).max(1e14) });
// La empresa de un movimiento no se cambia.
const editarSchema = tesoreriaSchema.omit({ empresaId: true }).partial();

router.get('/saldo', authenticateToken, async (req, res) => {
    try {
        const empresaId = req.query.empresaId || req.usuario.empresaId || null;
        if (!exigirAccesoEmpresa(req, res, empresaId)) return;
        const fila = await prisma.tesoreriaSaldo.findUnique({ where: { empresaId } });
        res.json({ saldoInicial: fila?.saldoInicial ?? 0 });
    } catch (err) {
        logger.error({ err }, 'Error obteniendo saldo inicial');
        res.status(500).json({ error: 'Error al obtener el saldo inicial' });
    }
});

router.put('/saldo', authenticateToken, writeLimiter, validate(saldoSchema), async (req, res) => {
    try {
        const { empresaId, saldoInicial } = req.body;
        if (!exigirAccesoEmpresa(req, res, empresaId)) return;
        await prisma.tesoreriaSaldo.upsert({ where: { empresaId }, create: { empresaId, saldoInicial }, update: { saldoInicial } });
        await auditLog(req.usuario.id, 'ACTUALIZAR', 'TesoreriaSaldo', empresaId, { saldoInicial }, req.ip, req.headers['user-agent']);
        res.json({ saldoInicial });
    } catch (err) {
        logger.error({ err }, 'Error guardando saldo inicial');
        res.status(500).json({ error: 'Error al guardar el saldo inicial' });
    }
});

router.put('/:id', authenticateToken, writeLimiter, validate(editarSchema), async (req, res) => {
    try {
        const actual = await prisma.tesoreriaMovimiento.findUnique({ where: { id: req.params.id }, select: { empresaId: true } });
        if (!actual) return res.status(404).json({ error: 'Movimiento no encontrado' });
        if (!exigirAccesoEmpresa(req, res, actual.empresaId)) return;
        const data = req.body.fecha ? { ...req.body, fecha: new Date(req.body.fecha) } : req.body;
        const mov = await prisma.tesoreriaMovimiento.update({ where: { id: req.params.id }, data });
        await auditLog(req.usuario.id, 'ACTUALIZAR', 'TesoreriaMovimiento', mov.id, req.body, req.ip, req.headers['user-agent']);
        res.json(mov);
    } catch (err) {
        logger.error({ err }, 'Error actualizando movimiento tesoreria');
        res.status(500).json({ error: 'Error al actualizar el movimiento' });
    }
});

router.delete('/:id', authenticateToken, writeLimiter, async (req, res) => {
    try {
        const actual = await prisma.tesoreriaMovimiento.findUnique({ where: { id: req.params.id }, select: { empresaId: true } });
        if (!actual) return res.status(404).json({ error: 'Movimiento no encontrado' });
        if (!exigirAccesoEmpresa(req, res, actual.empresaId)) return;
        await prisma.tesoreriaMovimiento.delete({ where: { id: req.params.id } });
        await auditLog(req.usuario.id, 'ELIMINAR', 'TesoreriaMovimiento', req.params.id, {}, req.ip, req.headers['user-agent']);
        res.json({ message: 'Movimiento eliminado' });
    } catch (err) {
        logger.error({ err }, 'Error eliminando movimiento tesoreria');
        res.status(500).json({ error: 'Error al eliminar el movimiento' });
    }
});

module.exports = router;

