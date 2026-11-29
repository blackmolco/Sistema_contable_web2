// Enlaces de un solo uso para crear la contrasena. Se usan al recuperar la
// clave y en los avisos de cuenta: por correo nunca viaja una contrasena.
const crypto = require('crypto');
const compartido = require('../shared');

const hashToken = (t) => crypto.createHash('sha256').update(t).digest('hex');

const urlFrontend = () => {
    const desdeCors = (process.env.CORS_ORIGINS || '').split(',').map(o => o.trim()).find(o => o && !o.includes('localhost') && !o.includes('127.0.0.1'));
    return (process.env.FRONTEND_URL || desdeCors || 'http://localhost:5173').replace(/\/$/, '');
};

async function crearEnlaceClave(usuarioId, minutos) {
    const { prisma } = compartido;
    const token = crypto.randomBytes(32).toString('hex');
    // Solo el ultimo enlace vale: se invalidan los anteriores sin usar.
    await prisma.restablecerClave.deleteMany({ where: { usuarioId, usadoEn: null } });
    await prisma.restablecerClave.create({
        data: { usuarioId, tokenHash: hashToken(token), expiraEn: new Date(Date.now() + minutos * 60 * 1000) },
    });
    return `${urlFrontend()}/?restablecer=${token}`;
}

// Texto para un aviso de cuenta: si el enlace no se puede crear, igual se avisa.
async function parrafoParaElegirClave(usuarioId, horas = 48) {
    try {
        const enlace = await crearEnlaceClave(usuarioId, horas * 60);
        return `Elige tu propia contraseña con este enlace (vence en ${horas} horas y solo sirve una vez):\n\n${enlace}\n\n` +
            'Si vence, usa "¿Olvidaste tu contraseña?" en la pantalla de ingreso.';
    } catch (err) {
        compartido.logger.warn({ err, usuarioId }, 'No se pudo crear el enlace de contrasena');
        return 'Para elegir tu contraseña usa "¿Olvidaste tu contraseña?" en la pantalla de ingreso.';
    }
}

module.exports = { crearEnlaceClave, parrafoParaElegirClave, hashToken };
