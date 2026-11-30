// Regimen tributario y tasa de PPM de cada empresa (los usan F22 y F29).
const { Router } = require('express');
const { z } = require('zod');
const rateLimit = require('express-rate-limit');
const { prisma, logger, auditLog } = require('../shared');
const { authenticateToken } = require('../middlewares/authenticate');
const { validate } = require('../middlewares/validate');
const { requireRole } = require('../middlewares/requireRole');
const { exigirAccesoEmpresa } = require('../middlewares/empresaAccess');

const router = Router();
const writeLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 100, message: { error: 'Limite de operaciones alcanzado' } });

const schema = z.object({
    empresaId: z.string().min(1),
    regimen: z.enum(['propyme', 'general', 'transparente']).nullable().optional(),
    // En porcentaje: 0,125 es 0,125%.
    tasaPpm: z.number().min(0).max(100).nullable().optional(),
});

const publica = (fila) => ({ regimen: fila?.regimen ?? null, tasaPpm: fila?.tasaPpm ?? null });

router.get('/', authenticateToken, async (req, res) => {
    try {
        const empresaId = req.query.empresaId || req.usuario.empresaId || null;
        if (!exigirAccesoEmpresa(req, res, empresaId)) return;
        res.json(publica(await prisma.configTributaria.findUnique({ where: { empresaId } })));
    } catch (err) {
        logger.error({ err }, 'Error obteniendo configuracion tributaria');
        res.status(500).json({ error: 'Error al obtener la configuración tributaria' });
    }
});

router.put('/', authenticateToken, requireRole('admin', 'administrador', 'supervisor', 'contador'), writeLimiter, validate(schema), async (req, res) => {
    try {
        const { empresaId, ...cambios } = req.body;
        if (!exigirAccesoEmpresa(req, res, empresaId)) return;
        const fila = await prisma.configTributaria.upsert({ where: { empresaId }, create: { empresaId, ...cambios }, update: cambios });
        await auditLog(req.usuario.id, 'ACTUALIZAR', 'ConfigTributaria', empresaId, cambios, req.ip, req.headers['user-agent']);
        res.json(publica(fila));
    } catch (err) {
        logger.error({ err }, 'Error guardando configuracion tributaria');
        res.status(500).json({ error: 'Error al guardar la configuración tributaria' });
    }
});

module.exports = router;
