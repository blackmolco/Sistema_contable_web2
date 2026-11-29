// El token dura horas: antes, un usuario desactivado o con el acceso cambiado
// seguia entrando con los permisos viejos hasta que vencia. Cada peticion se
// contrasta con la base (con una memoria corta para no consultarla siempre).
const compartido = require('../shared');

const VIGENCIA_MS = 30_000;
const memoria = new Map(); // id -> { fila, vence }

const olvidarUsuario = (id) => memoria.delete(id);

async function leerUsuario(id) {
    const guardado = memoria.get(id);
    if (guardado && guardado.vence > Date.now()) return guardado.fila;
    const fila = await compartido.prisma.usuario.findUnique({
        where: { id },
        select: { activo: true, rol: true, empresaId: true, accesoRemuneraciones: true },
    });
    memoria.set(id, { fila, vence: Date.now() + VIGENCIA_MS });
    return fila;
}

// null si puede seguir; si no, { status, error }.
async function revisarSesion(token) {
    const fila = await leerUsuario(token.id);
    if (!fila || fila.activo === false) return { status: 401, error: 'Tu usuario esta desactivado' };
    const cambio = (fila.rol !== undefined && (fila.rol !== token.rol || (fila.empresaId ?? null) !== (token.empresaId ?? null)))
        || (fila.accesoRemuneraciones !== undefined && token.accesoRemuneraciones !== undefined && fila.accesoRemuneraciones !== token.accesoRemuneraciones);
    // 403: la aplicacion renueva el token sola y sigue con los permisos nuevos.
    return cambio ? { status: 403, error: 'Tu acceso cambio, vuelve a ingresar' } : null;
}

module.exports = { revisarSesion, olvidarUsuario };
