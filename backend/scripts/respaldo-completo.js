// Uso: node scripts/respaldo-completo.js [carpeta] [--conservar 14]
//
// Guarda un respaldo JSON (con checksum) de CADA empresa activa en la carpeta
// indicada (por defecto backend/backups/completo), en una subcarpeta con la
// fecha, y verifica cada archivo al escribirlo. La subcarpeta solo se crea si
// salieron todas las empresas, y se conservan las N completas mas recientes
// (por defecto 14). Pensado para correrlo a diario desde un equipo propio (con
// el Programador de tareas de Windows) y asi tener una copia FUERA del
// proveedor de base de datos.
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const path = require('path');
const { PrismaClient } = require('@prisma/client');
const { respaldarTodo } = require('../services/respaldoDiario');

// Aguanta cortes de internet: hasta 10 intentos separados por 2 minutos.
const REINTENTOS = { intentos: 10, pausaMs: 2 * 60 * 1000 };
// Si algo queda colgado, se corta y cuenta como fallo.
const LIMITE_MS = 45 * 60 * 1000;

const prisma = new PrismaClient();

async function main() {
    const args = process.argv.slice(2);
    const iConservar = args.indexOf('--conservar');
    const conservar = iConservar >= 0 ? parseInt(args[iConservar + 1], 10) || 14 : 14;
    const posicional = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--conservar');
    const carpeta = path.resolve(posicional || path.join(__dirname, '..', 'backups', 'completo'));

    const { destino, borradas } = await respaldarTodo({ prisma, carpeta, conservar, ...REINTENTOS });
    if (borradas.vacias.length) console.log(`Se quitaron ${borradas.vacias.length} carpetas vacias de intentos fallidos.`);
    console.log(`\nRespaldos en ${destino}. Se conservan los ultimos ${conservar} completos.`);
}

setTimeout(() => {
    console.error('ERROR El respaldo tardo mas de 45 minutos y se detuvo');
    process.exit(1);
}, LIMITE_MS).unref();

main().catch(e => { console.error('ERROR', e.message); process.exitCode = 1; }).finally(() => prisma.$disconnect());
