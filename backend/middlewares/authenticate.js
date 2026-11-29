const jwt = require('jsonwebtoken');
const { getJwtSecret, logger } = require('../shared');
const { revisarSesion } = require('../services/estadoSesion');

async function authenticateToken(req, res, next) {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    if (!token) {
        return res.status(401).json({ error: 'Token de autenticacion requerido' });
    }
    let decoded;
    try {
        decoded = jwt.verify(token, getJwtSecret());
    } catch (err) {
        return res.status(403).json({ error: 'Token invalido o expirado' });
    }
    try {
        const rechazo = await revisarSesion(decoded);
        if (rechazo) return res.status(rechazo.status).json({ error: rechazo.error });
    } catch (err) {
        logger.error({ err }, 'No se pudo comprobar la sesion');
        return res.status(503).json({ error: 'No se pudo comprobar tu sesion, intenta de nuevo' });
    }
    req.usuario = decoded;
    next();
}

module.exports = { authenticateToken };
