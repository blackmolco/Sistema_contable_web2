const { Router } = require('express');
const { z } = require('zod');
const rateLimit = require('express-rate-limit');
const { prisma, logger, auditLog } = require('../shared');
const { authenticateToken } = require('../middlewares/authenticate');
const { validate } = require('../middlewares/validate');
const { parsePagination, paginatedResponse } = require('../middlewares/pagination');
const { exigirAccesoEmpresa } = require('../middlewares/empresaAccess');

const router = Router();
const writeLimiter = rateLimit({
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
    max: parseInt(process.env.RATE_LIMIT_WRITE_MAX) || 500,
    message: { error: 'Limite de operaciones alcanzado' },
});

const cantidad = z.number().min(0).max(1e12);
const campos = {
    codigo: z.string().trim().min(1).max(50),
    nombre: z.string().trim().min(1).max(200),
    descripcion: z.string().max(500).default(''),
    categoria: z.string().max(100),
    unidad: z.string().max(20).default('UND'),
    precioCosto: cantidad.default(0),
    precioVenta: cantidad.default(0),
    stockActual: cantidad.default(0),
    stockMinimo: cantidad.default(0),
    ubicacion: z.string().max(100).optional().nullable(),
    proveedor: z.string().max(200).optional().nullable(),
    activo: z.boolean().default(true),
};
const crearSchema = z.object({ ...campos, empresaId: z.string().min(1) });
// La empresa de un producto no se cambia.
const editarSchema = z.object(campos).partial();

const REPETIDO = 'Ya existe un producto con ese código en esta empresa';

function responderError(res, err, mensaje) {
    if (err.code === 'P2002') return res.status(409).json({ error: REPETIDO });
    logger.error({ err }, mensaje);
    return res.status(500).json({ error: mensaje });
}

router.get('/', authenticateToken, async (req, res) => {
    try {
        const { page, limit, offset } = parsePagination(req);
        const empresaId = req.query.empresaId || req.usuario.empresaId || null;
        if (!exigirAccesoEmpresa(req, res, empresaId)) return;
        const where = { empresaId };
        const [total, productos] = await Promise.all([
            prisma.inventarioProducto.count({ where }),
            prisma.inventarioProducto.findMany({ where, orderBy: [{ codigo: 'asc' }], skip: offset, take: limit }),
        ]);
        res.json(paginatedResponse(productos, total, page, limit));
    } catch (err) {
        responderError(res, err, 'Error al obtener el inventario');
    }
});

router.post('/', authenticateToken, writeLimiter, validate(crearSchema), async (req, res) => {
    try {
        if (!exigirAccesoEmpresa(req, res, req.body.empresaId)) return;
        const producto = await prisma.inventarioProducto.create({ data: req.body });
        await auditLog(req.usuario.id, 'CREAR', 'InventarioProducto', producto.id, { codigo: producto.codigo }, req.ip, req.headers['user-agent']);
        res.status(201).json(producto);
    } catch (err) {
        responderError(res, err, 'Error al crear el producto');
    }
});

router.put('/:id', authenticateToken, writeLimiter, validate(editarSchema), async (req, res) => {
    try {
        const actual = await prisma.inventarioProducto.findUnique({ where: { id: req.params.id }, select: { empresaId: true } });
        if (!actual) return res.status(404).json({ error: 'Producto no encontrado' });
        if (!exigirAccesoEmpresa(req, res, actual.empresaId)) return;
        const producto = await prisma.inventarioProducto.update({ where: { id: req.params.id }, data: req.body });
        await auditLog(req.usuario.id, 'ACTUALIZAR', 'InventarioProducto', producto.id, req.body, req.ip, req.headers['user-agent']);
        res.json(producto);
    } catch (err) {
        responderError(res, err, 'Error al actualizar el producto');
    }
});

router.delete('/:id', authenticateToken, writeLimiter, async (req, res) => {
    try {
        const actual = await prisma.inventarioProducto.findUnique({ where: { id: req.params.id }, select: { empresaId: true, codigo: true } });
        if (!actual) return res.status(404).json({ error: 'Producto no encontrado' });
        if (!exigirAccesoEmpresa(req, res, actual.empresaId)) return;
        await prisma.inventarioProducto.delete({ where: { id: req.params.id } });
        await auditLog(req.usuario.id, 'ELIMINAR', 'InventarioProducto', req.params.id, { codigo: actual.codigo }, req.ip, req.headers['user-agent']);
        res.json({ message: 'Producto eliminado' });
    } catch (err) {
        responderError(res, err, 'Error al eliminar el producto');
    }
});

module.exports = router;
