const { Router } = require('express');
const { logger } = require('../shared');
const { authenticateToken } = require('../middlewares/authenticate');
const { requireRole } = require('../middlewares/requireRole');
const normativa = require('../normativa');
const { prisma } = require('../shared');

const router = Router();

router.get('/', authenticateToken, async (req, res) => {
    try {
        res.json(normativa.getNormativaCompleta());
    } catch (err) {
        logger.error({ err }, 'Error obteniendo normativa');
        res.status(500).json({ error: 'Error al obtener normativa' });
    }
});

router.post('/actualizar', authenticateToken, requireRole('admin', 'administrador'), async (req, res) => {
    try {
        const resultado = await normativa.actualizarDesdeSII(prisma);
        res.json(resultado);
    } catch (err) {
        logger.error({ err }, 'Error actualizando normativa');
        res.status(500).json({ error: 'Error al actualizar normativa' });
    }
});

module.exports = router;
