// Respaldo de todas las empresas a una carpeta con la fecha del dia.
//
// La carpeta del dia solo aparece cuando TODAS las empresas quedaron escritas y
// verificadas: se arma primero en una carpeta temporal. Asi un proceso cortado a
// la mitad no deja carpetas vacias que ocupen el lugar de los respaldos buenos.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { exportarEmpresa, verificarRespaldo } = require('./respaldo');

const ES_FECHA = /^\d{4}-\d{2}-\d{2}$/;

const esCompleta = (ruta) => fs.readdirSync(ruta).some(f => /^respaldo_.*\.json$/.test(f));

// Borra las carpetas de fecha vacias y las completas mas antiguas que sobren.
function depurar(carpeta, conservar) {
    const fechas = fs.readdirSync(carpeta, { withFileTypes: true })
        .filter(d => d.isDirectory() && ES_FECHA.test(d.name))
        .map(d => d.name)
        .sort();
    const completas = fechas.filter(n => esCompleta(path.join(carpeta, n)));
    // Solo se borra una carpeta sin respaldos si de verdad no tiene nada.
    const vacias = fechas.filter(n => fs.readdirSync(path.join(carpeta, n)).length === 0);
    const sobran = completas.slice(0, Math.max(0, completas.length - Math.max(1, conservar)));
    for (const n of [...vacias, ...sobran]) fs.rmSync(path.join(carpeta, n), { recursive: true, force: true });
    return { vacias, sobran };
}

const esperar = (ms) => new Promise(r => setTimeout(r, ms));

// Reintenta porque a primera hora la red del equipo puede no estar lista.
async function conReintentos(tarea, { intentos, pausaMs, avisar }) {
    for (let i = 1; ; i++) {
        try { return await tarea(); } catch (e) {
            if (i >= intentos) throw e;
            avisar(`Intento ${i} fallido (${String(e.message).split('\n').pop()}). Se reintenta.`);
            await esperar(pausaMs);
        }
    }
}

async function respaldarTodo({
    prisma, carpeta, conservar = 14, dia = new Date().toISOString().slice(0, 10),
    intentos = 3, pausaMs = 60_000, log = console.log, exportar = exportarEmpresa,
}) {
    fs.mkdirSync(carpeta, { recursive: true });
    const temporal = fs.mkdtempSync(path.join(os.tmpdir(), 'respaldo-contable-'));
    try {
        const empresas = await conReintentos(
            () => prisma.empresa.findMany({ where: { activo: true }, select: { id: true, rut: true, razonSocial: true } }),
            { intentos, pausaMs, avisar: log },
        );
        if (!empresas.length) throw new Error('No se encontro ninguna empresa activa para respaldar');

        const archivos = [];
        for (const e of empresas) {
            const respaldo = await conReintentos(() => exportar(prisma, e.id), { intentos, pausaMs, avisar: log });
            const nombre = `respaldo_${e.rut.replace(/[^0-9kK]/g, '')}.json`;
            const archivo = path.join(temporal, nombre);
            fs.writeFileSync(archivo, JSON.stringify(respaldo));
            const v = verificarRespaldo(JSON.parse(fs.readFileSync(archivo, 'utf8')));
            if (!v.ok) throw new Error(`El respaldo de ${e.razonSocial} no paso la verificacion: ${v.errores.join('; ')}`);
            const filas = Object.values(respaldo.conteos).reduce((s, n) => s + n, 0);
            log(`OK  ${e.razonSocial} - ${filas} filas - ${(fs.statSync(archivo).size / 1024).toFixed(0)} KB`);
            archivos.push(nombre);
        }

        const destino = path.join(carpeta, dia);
        fs.mkdirSync(destino, { recursive: true });
        for (const nombre of archivos) fs.copyFileSync(path.join(temporal, nombre), path.join(destino, nombre));
        const borradas = depurar(carpeta, conservar);
        return { destino, archivos, borradas };
    } finally {
        fs.rmSync(temporal, { recursive: true, force: true });
    }
}

module.exports = { respaldarTodo, depurar };
