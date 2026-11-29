// Reglas que protegen los libros cuando se modifican documentos y honorarios:
// un mes cerrado no cambia, y lo que ya tiene comprobante vigente no se edita
// ni se borra por separado (quedaria el comprobante sin respaldo, o distinto).
const { exigirPeriodoAbierto } = require('./periodos');

const conflicto = (mensaje) => Object.assign(new Error(mensaje), { status: 409 });

// "2026-05" -> una fecha de ese mes.
const fechaDePeriodo = (periodo) => (periodo ? `${periodo}-15` : null);

async function exigirPeriodosAbiertos(db, empresaId, fechas) {
    const meses = new Map();
    for (const f of fechas) {
        if (!f) continue;
        const d = new Date(f);
        if (!Number.isNaN(d.getTime())) meses.set(d.toISOString().slice(0, 7), d);
    }
    for (const d of meses.values()) await exigirPeriodoAbierto(db, empresaId, d);
}

async function comprobanteVigente(db, asientoId) {
    if (!asientoId) return null;
    const asiento = await db.asientoContable.findUnique({ where: { id: asientoId }, select: { numero: true, estado: true } });
    return asiento && asiento.estado !== 'anulado' ? asiento : null;
}

async function exigirSinComprobante(db, asientoId, que) {
    const asiento = await comprobanteVigente(db, asientoId);
    if (asiento) {
        throw conflicto(`${que} tiene el comprobante #${asiento.numero}. Anula ese comprobante en Asientos Contables (anula ambos).`);
    }
}

const comparable = (v) => {
    if (v === undefined || v === null || v === '') return '';
    if (v instanceof Date) return v.toISOString().slice(0, 10);
    return String(v);
};

// Que campos contables cambian de verdad (la pantalla reenvia el registro entero).
const camposCambiados = (actual, nuevos, campos) =>
    campos.filter(c => nuevos[c] !== undefined && comparable(nuevos[c]) !== comparable(actual[c]));

module.exports = { exigirPeriodosAbiertos, exigirSinComprobante, comprobanteVigente, camposCambiados, fechaDePeriodo, conflicto };
