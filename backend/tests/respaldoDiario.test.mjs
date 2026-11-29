// Respaldo diario (services/respaldoDiario.js): una carpeta de fecha solo
// existe si salio completa, y las vacias no desplazan a los respaldos buenos.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { createRequire } from 'module';
import fs from 'fs';
import os from 'os';
import path from 'path';

const require = createRequire(import.meta.url);
const { respaldarTodo, depurar } = require('../services/respaldoDiario');
const { checksum, ORDEN, FORMATO, VERSION } = require('../services/respaldo');

const empresas = [
  { id: 'e1', rut: '11.111.111-1', razonSocial: 'Uno' },
  { id: 'e2', rut: '22.222.222-2', razonSocial: 'Dos' },
];
const prisma = { empresa: { findMany: async () => empresas } };

const exportar = async (_p, id) => {
  const tablas = Object.fromEntries(ORDEN.map(m => [m, m === 'Empresa' ? [{ id }] : []]));
  const conteos = Object.fromEntries(ORDEN.map(m => [m, tablas[m].length]));
  return { formato: FORMATO, version: VERSION, conteos, checksum: checksum(tablas), tablas };
};

let carpeta;
beforeEach(() => { carpeta = fs.mkdtempSync(path.join(os.tmpdir(), 'prueba-respaldo-')); });
afterEach(() => { fs.rmSync(carpeta, { recursive: true, force: true }); });

const correr = (extra = {}) => respaldarTodo({ prisma, carpeta, dia: '2026-11-29', pausaMs: 0, log: () => {}, exportar, ...extra });
const crear = (nombre, archivos = []) => {
  fs.mkdirSync(path.join(carpeta, nombre), { recursive: true });
  archivos.forEach(a => fs.writeFileSync(path.join(carpeta, nombre, a), '{}'));
};

describe('respaldarTodo', () => {
  it('deja un archivo verificado por cada empresa', async () => {
    const r = await correr();
    expect(fs.readdirSync(r.destino).sort()).toEqual(['respaldo_111111111.json', 'respaldo_222222222.json']);
  });

  it('si una empresa falla no crea la carpeta del dia', async () => {
    const falla = async (p, id) => { if (id === 'e2') throw new Error('sin conexion'); return exportar(p, id); };
    await expect(correr({ exportar: falla })).rejects.toThrow('sin conexion');
    expect(fs.readdirSync(carpeta)).toEqual([]);
  });

  it('un fallo no pisa el respaldo completo que ya existia ese dia', async () => {
    await correr();
    await expect(correr({ exportar: async () => { throw new Error('corte'); } })).rejects.toThrow('corte');
    expect(fs.readdirSync(path.join(carpeta, '2026-11-29'))).toHaveLength(2);
  });

  it('reintenta cuando la conexion falla una vez', async () => {
    let veces = 0;
    const inestable = async (p, id) => { if (veces++ === 0) throw new Error('red'); return exportar(p, id); };
    const r = await correr({ exportar: inestable });
    expect(r.archivos).toHaveLength(2);
  });

  it('rechaza un respaldo alterado', async () => {
    const malo = async (p, id) => ({ ...(await exportar(p, id)), checksum: 'otro' });
    await expect(correr({ exportar: malo })).rejects.toThrow('verificacion');
    expect(fs.readdirSync(carpeta)).toEqual([]);
  });

  it('sin empresas activas es un fallo, no un respaldo vacio', async () => {
    await expect(correr({ prisma: { empresa: { findMany: async () => [] } } })).rejects.toThrow('empresa activa');
  });
});

describe('depurar', () => {
  it('quita las carpetas vacias y conserva las N completas mas recientes', () => {
    crear('2026-11-20', ['respaldo_1.json']);
    crear('2026-11-21', ['respaldo_1.json']);
    crear('2026-11-22');
    crear('2026-11-23', ['respaldo_1.json']);
    crear('2026-11-24');
    crear('otra-cosa');
    depurar(carpeta, 2);
    expect(fs.readdirSync(carpeta).sort()).toEqual(['2026-11-21', '2026-11-23', 'otra-cosa']);
  });

  it('no borra una carpeta de fecha que tiene otros archivos', () => {
    crear('2026-01-01', ['nota.txt']);
    crear('2026-11-23', ['respaldo_1.json']);
    depurar(carpeta, 1);
    expect(fs.readdirSync(carpeta).sort()).toEqual(['2026-01-01', '2026-11-23']);
  });
});
