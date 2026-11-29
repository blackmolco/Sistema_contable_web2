const { Router } = require('express');
const { prisma, logger, auditLog } = require('../shared');
const { authenticateToken } = require('../middlewares/authenticate');
const { validate } = require('../middlewares/validate');
const { parsePagination, paginatedResponse } = require('../middlewares/pagination');
const { z } = require('zod');
const rateLimit = require('express-rate-limit');
const { exigirPeriodoAbierto } = require('../services/periodos');
const { exigirCuentasDeEmpresa } = require('../services/validaciones');
const { exigirAccesoEmpresa } = require('../middlewares/empresaAccess');

const router = Router();

/**
 * @swagger
 * /api/asientos:
 *   get:
 *     summary: Listar asientos contables
 *     tags: [Asientos]
 *     parameters:
 *       - in: query
 *         name: empresaId
 *         schema: { type: string, format: uuid }
 *       - in: query
 *         name: estado
 *         schema: { type: string, enum: [pendiente, contabilizado, anulado] }
 *       - in: query
 *         name: desde
 *         schema: { type: string, format: date }
 *       - in: query
 *         name: hasta
 *         schema: { type: string, format: date }
 *       - in: query
 *         name: page
 *         schema: { type: integer, default: 1 }
 *     responses:
 *       200:
 *         description: Lista de asientos contables
 *       401:
 *         description: No autorizado
 */
const writeLimiter = rateLimit({
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
    max: parseInt(process.env.RATE_LIMIT_WRITE_MAX) || 500,
    message: { error: 'Limite de operaciones alcanzado' },
});

router.post('/:id/reversar', authenticateToken, writeLimiter, async (req, res) => {
    try {
        const original = await prisma.asientoContable.findUnique({ where: { id: req.params.id }, include: { detalles: true } });
        if (!original) return res.status(404).json({ error: 'Asiento no encontrado' });
        if (!exigirAccesoEmpresa(req, res, original.empresaId)) return;
        if (original.estado !== 'contabilizado') return res.status(409).json({ error: 'Solo se pueden reversar asientos contabilizados' });
        const tipoReverso = `reverso:${original.id}`;
        const existente = await prisma.asientoContable.findFirst({ where: { empresaId: original.empresaId, tipo: tipoReverso } });
        if (existente) return res.status(409).json({ error: `El asiento ya fue reversado por el comprobante ${existente.numero}` });
        const motivo = String(req.body?.motivo || '').trim();
        if (motivo.length < 3) return res.status(400).json({ error: 'Indique el motivo del reverso' });
        const fecha = req.body?.fecha ? new Date(req.body.fecha) : new Date();
        const asiento = await prisma.$transaction(async tx => {
            await exigirPeriodoAbierto(tx, original.empresaId, fecha);
            const empresa = await tx.empresa.update({ where: { id: original.empresaId }, data: { ultimoNumeroAsiento: { increment: 1 } } });
            return tx.asientoContable.create({
                data: {
                    numero: empresa.ultimoNumeroAsiento, fecha, glosa: `Reverso asiento #${original.numero} — ${motivo}`,
                    estado: 'contabilizado', tipo: tipoReverso, empresaId: original.empresaId, usuarioId: req.usuario.id,
                    detalles: { create: original.detalles.map(d => ({ cuentaId: d.cuentaId, cuentaCodigo: d.cuentaCodigo, cuentaNombre: d.cuentaNombre, debe: d.haber, haber: d.debe, glosa: d.glosa, rutAuxiliar: d.rutAuxiliar, nombreAuxiliar: d.nombreAuxiliar, documentoId: d.documentoId })) },
                }, include: { detalles: true },
            });
        });
        await auditLog(req.usuario.id, 'REVERSAR', 'AsientoContable', original.id, { asientoReversoId: asiento.id, motivo }, req.ip, req.headers['user-agent']);
        res.status(201).json(asiento);
    } catch (err) {
        if (err.status) return res.status(err.status).json({ error: err.message });
        logger.error({ err }, 'Error reversando asiento');
        res.status(500).json({ error: 'No se pudo reversar el asiento' });
    }
});

const detalleAsientoSchema = z.object({
    cuentaId: z.string().min(1).optional().nullable(),
    cuentaCodigo: z.string().max(50).optional().nullable(),
    cuentaNombre: z.string().max(200).optional().nullable(),
    debe: z.number().min(0).default(0),
    haber: z.number().min(0).default(0),
    glosa: z.string().max(500).optional().nullable(),
    rutAuxiliar: z.string().max(20).optional().nullable(),
    nombreAuxiliar: z.string().max(200).optional().nullable(),
    documentoId: z.string().max(100).optional().nullable(),
});

const asientoSchema = z.object({
    id: z.string().min(1).optional(),
    // numero es opcional: al crear, el servidor lo asigna de forma atomica
    // (Empresa.ultimoNumeroAsiento) para que nunca choque bajo concurrencia
    // (dos pestanas, o un import masivo del SII). Solo se respeta el valor
    // del cliente al EDITAR un asiento que ya existe.
    numero: z.number().int().positive().optional(),
    fecha: z.string().datetime().or(z.string().date()),
    glosa: z.string().min(2).max(1000),
    estado: z.enum(['pendiente', 'contabilizado', 'anulado']).default('pendiente'),
    tipo: z.string().max(50).optional().nullable(),
    detalles: z.array(detalleAsientoSchema).min(1),
    empresaId: z.string().min(1).optional().nullable(),
});

router.post('/:id/corregir', authenticateToken, writeLimiter, async (req, res) => {
    try {
        const original = await prisma.asientoContable.findUnique({ where: { id: req.params.id }, include: { detalles: true } });
        if (!original) return res.status(404).json({ error: 'Asiento no encontrado' });
        if (!exigirAccesoEmpresa(req, res, original.empresaId)) return;
        if (original.estado !== 'contabilizado') return res.status(409).json({ error: 'Solo se corrigen por reverso los comprobantes contabilizados' });

        const motivo = String(req.body?.motivo || '').trim();
        if (motivo.length < 3) return res.status(400).json({ error: 'Indique el motivo de la correccion' });
        const parsed = asientoSchema.pick({ fecha: true, glosa: true, detalles: true }).safeParse(req.body);
        if (!parsed.success) return res.status(400).json({ error: 'Datos de correccion invalidos', detalles: parsed.error.flatten() });
        const { fecha, glosa, detalles } = parsed.data;
        const totalDebe = detalles.reduce((s, d) => s + d.debe, 0);
        const totalHaber = detalles.reduce((s, d) => s + d.haber, 0);
        if (Math.abs(totalDebe - totalHaber) > 0.01) return res.status(400).json({ error: 'El comprobante corregido no esta cuadrado' });

        const yaCorregido = await prisma.asientoContable.findFirst({ where: { empresaId: original.empresaId, tipo: `correccion:${original.id}` } });
        if (yaCorregido) return res.status(409).json({ error: `El comprobante ya fue corregido mediante el asiento ${yaCorregido.numero}` });

        const resultado = await prisma.$transaction(async tx => {
            await exigirPeriodoAbierto(tx, original.empresaId, fecha);
            await exigirCuentasDeEmpresa(tx, original.empresaId, detalles.map(d => d.cuentaId));
            const empresa = await tx.empresa.update({ where: { id: original.empresaId }, data: { ultimoNumeroAsiento: { increment: 2 } } });
            const numeroCorreccion = empresa.ultimoNumeroAsiento;
            const reverso = await tx.asientoContable.create({
                data: {
                    numero: numeroCorreccion - 1, fecha: new Date(fecha), glosa: `Reverso asiento #${original.numero} - ${motivo}`,
                    estado: 'contabilizado', tipo: `reverso:${original.id}`, empresaId: original.empresaId, usuarioId: req.usuario.id,
                    detalles: { create: original.detalles.map(d => ({ cuentaId: d.cuentaId, cuentaCodigo: d.cuentaCodigo, cuentaNombre: d.cuentaNombre, debe: d.haber, haber: d.debe, glosa: d.glosa, rutAuxiliar: d.rutAuxiliar, nombreAuxiliar: d.nombreAuxiliar, documentoId: d.documentoId })) },
                }, include: { detalles: true },
            });
            const corregido = await tx.asientoContable.create({
                data: {
                    numero: numeroCorreccion, fecha: new Date(fecha), glosa, estado: 'contabilizado', tipo: `correccion:${original.id}`,
                    empresaId: original.empresaId, usuarioId: req.usuario.id, detalles: { create: detalles.map(d => ({ ...d })) },
                }, include: { detalles: true },
            });
            return { reverso, corregido };
        }, { timeout: 15000 });
        await auditLog(req.usuario.id, 'CORREGIR', 'AsientoContable', original.id, { reversoId: resultado.reverso.id, corregidoId: resultado.corregido.id, motivo }, req.ip, req.headers['user-agent']);
        res.status(201).json(resultado);
    } catch (err) {
        if (err.status) return res.status(err.status).json({ error: err.message });
        logger.error({ err }, 'Error corrigiendo asiento');
        res.status(500).json({ error: 'No se pudo corregir el comprobante' });
    }
});

router.get('/', authenticateToken, async (req, res) => {
    try {
        const { page, limit, offset } = parsePagination(req);
        const { empresaId, estado, desde, hasta } = req.query;
        const empresaSeleccionada = empresaId || req.usuario.empresaId || null;
        if (!exigirAccesoEmpresa(req, res, empresaSeleccionada)) return;
        const where = {};
        where.empresaId = empresaSeleccionada;
        if (estado) where.estado = estado;
        if (desde || hasta) {
            where.fecha = {};
            if (desde) where.fecha.gte = new Date(desde);
            if (hasta) where.fecha.lte = new Date(hasta);
        }
        const [total, asientos] = await Promise.all([
            prisma.asientoContable.count({ where }),
            prisma.asientoContable.findMany({
                where,
                include: { detalles: true },
                orderBy: [{ fecha: 'desc' }, { numero: 'desc' }],
                skip: offset,
                take: limit,
            }),
        ]);
        res.json(paginatedResponse(asientos, total, page, limit));
    } catch (err) {
        logger.error({ err }, 'Error obteniendo asientos');
        res.status(500).json({ error: 'Error al obtener asientos' });
    }
});

router.post('/', authenticateToken, writeLimiter, validate(asientoSchema), async (req, res) => {
    try {
        const { id, detalles, ...asientoData } = req.body;
        const totalDebe = detalles.reduce((sum, d) => sum + d.debe, 0);
        const totalHaber = detalles.reduce((sum, d) => sum + d.haber, 0);
        if (Math.abs(totalDebe - totalHaber) > 0.01) {
            return res.status(400).json({ error: 'El asiento no esta cuadrado', totalDebe, totalHaber, diferencia: totalDebe - totalHaber });
        }
        const empresaId = asientoData.empresaId ?? null;
        if (!exigirAccesoEmpresa(req, res, empresaId)) return;
        const existente = id ? await prisma.asientoContable.findUnique({ where: { id }, select: { id: true, estado: true, empresaId: true, fecha: true } }) : null;
        if (existente && existente.estado !== 'pendiente') {
            return res.status(409).json({ error: 'Solo se pueden editar asientos pendientes. Use un asiento reverso para corregir un comprobante contabilizado.' });
        }
        if (existente && existente.empresaId !== empresaId) {
            return res.status(403).json({ error: 'El asiento pertenece a otra empresa' });
        }

        const asiento = await prisma.$transaction(async (tx) => {
            await exigirPeriodoAbierto(tx, empresaId, asientoData.fecha);
            // Tampoco se puede sacar un borrador de un mes cerrado cambiandole la fecha.
            if (existente?.fecha) await exigirPeriodoAbierto(tx, empresaId, existente.fecha);
            await exigirCuentasDeEmpresa(tx, empresaId, detalles.map(d => d.cuentaId));
            const asientoId = existente ? existente.id : (id || require('crypto').randomUUID());
            await tx.detalleAsiento.deleteMany({ where: { asientoId } });

            if (existente) {
                // Editar: se respeta el numero existente (no se reasigna).
                return tx.asientoContable.update({
                    where: { id: asientoId },
                    data: {
                        ...asientoData,
                        numero: asientoData.numero ?? undefined,
                        fecha: new Date(asientoData.fecha),
                        detalles: { create: detalles.map(d => ({ ...d })) },
                    },
                    include: { detalles: true },
                });
            }

            // Crear: el numero SIEMPRE lo asigna el servidor, atomico por
            // empresa. El UPDATE sobre la fila de Empresa se serializa a
            // nivel de fila en Postgres — dos transacciones concurrentes no
            // pueden llevarse el mismo numero (a diferencia de leer un max()
            // y sumarle 1, que sí puede chocar bajo concurrencia).
            let numero = asientoData.numero;
            if (empresaId) {
                const empresa = await tx.empresa.update({
                    where: { id: empresaId },
                    data: { ultimoNumeroAsiento: { increment: 1 } },
                });
                numero = empresa.ultimoNumeroAsiento;
            } else if (!numero) {
                numero = 1;
            }

            return tx.asientoContable.create({
                data: {
                    id: asientoId,
                    ...asientoData,
                    numero,
                    fecha: new Date(asientoData.fecha),
                    usuarioId: req.usuario.id,
                    detalles: { create: detalles.map(d => ({ ...d })) },
                },
                include: { detalles: true },
            });
        }, { timeout: 15000 });

        await auditLog(req.usuario.id, existente ? 'ACTUALIZAR' : 'CREAR', 'AsientoContable', asiento.id, { numero: asiento.numero, totalDebe, totalHaber }, req.ip, req.headers['user-agent']);
        res.status(201).json(asiento);
    } catch (err) {
        if (err.status) return res.status(err.status).json({ error: err.message });
        if (err.code === 'P2002') {
            return res.status(409).json({ error: 'Numero de asiento duplicado, reintente' });
        }
        logger.error({ err }, 'Error creando asiento');
        res.status(500).json({ error: 'Error al crear asiento' });
    }
});

router.put('/:id', authenticateToken, writeLimiter, async (req, res) => {
    try {
        const { estado } = req.body;
        if (!['pendiente', 'contabilizado', 'anulado'].includes(estado)) {
            return res.status(400).json({ error: 'Estado de asiento no valido' });
        }
        const actual = await prisma.asientoContable.findUnique({ where: { id: req.params.id } });
        if (!actual) return res.status(404).json({ error: 'Asiento no encontrado' });
        if (!exigirAccesoEmpresa(req, res, actual.empresaId)) return;
        if (actual.estado === 'anulado') {
            return res.status(409).json({ error: 'Un asiento anulado no puede modificarse' });
        }
        if (actual.estado === 'contabilizado' && estado === 'pendiente') {
            return res.status(409).json({ error: 'Un asiento contabilizado debe corregirse mediante reverso' });
        }
        // Anular un comprobante que nace de un documento (factura, boleta de
        // honorarios) anula tambien ese documento. Si no, seguiria saliendo en el
        // Libro de Ventas/Compras y en el F29 sin un asiento que lo respalde.
        // Todo en una transaccion: o se anulan los dos o ninguno.
        let documentosAnulados = 0;
        let honorariosAnulados = 0;
        const asiento = await prisma.$transaction(async (tx) => {
            // Contabilizar o anular cambia los libros del mes del comprobante.
            await exigirPeriodoAbierto(tx, actual.empresaId, actual.fecha);
            const actualizado = await tx.asientoContable.update({
                where: { id: req.params.id },
                data: { estado },
                include: { detalles: true },
            });
            if (estado === 'anulado') {
                const filtro = { asientoId: actualizado.id, empresaId: actualizado.empresaId, estado: { not: 'anulado' } };
                documentosAnulados = (await tx.documentoTributario.updateMany({ where: filtro, data: { estado: 'anulado' } })).count;
                honorariosAnulados = (await tx.honorario.updateMany({ where: filtro, data: { estado: 'anulado' } })).count;
            }
            return actualizado;
        });
        await auditLog(req.usuario.id, 'ACTUALIZAR', 'AsientoContable', asiento.id,
            estado === 'anulado' ? { estado, documentosAnulados, honorariosAnulados } : { estado },
            req.ip, req.headers['user-agent']);
        res.json({ ...asiento, documentosAnulados, honorariosAnulados });
    } catch (err) {
        if (err.status) return res.status(err.status).json({ error: err.message });
        logger.error({ err }, 'Error actualizando asiento');
        res.status(500).json({ error: 'Error al actualizar asiento' });
    }
});

router.delete('/:id', authenticateToken, writeLimiter, async (req, res) => {
    try {
        const actual = await prisma.asientoContable.findUnique({ where: { id: req.params.id }, select: { estado: true, empresaId: true, fecha: true } });
        if (!actual) return res.status(404).json({ error: 'Asiento no encontrado' });
        if (!exigirAccesoEmpresa(req, res, actual.empresaId)) return;
        if (actual.estado !== 'pendiente') {
            return res.status(409).json({ error: 'Solo se pueden eliminar asientos pendientes' });
        }
        await exigirPeriodoAbierto(prisma, actual.empresaId, actual.fecha);
        await prisma.asientoContable.delete({ where: { id: req.params.id } });
        await auditLog(req.usuario.id, 'ELIMINAR', 'AsientoContable', req.params.id, {}, req.ip, req.headers['user-agent']);
        res.json({ message: 'Asiento eliminado' });
    } catch (err) {
        if (err.status) return res.status(err.status).json({ error: err.message });
        logger.error({ err }, 'Error eliminando asiento');
        res.status(500).json({ error: 'Error al eliminar asiento' });
    }
});

module.exports = router;
