// Quien puede cargar los indicadores Previred (valen para todas las empresas).
// Sin base de datos: shared.prisma se reemplaza por un doble.
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const dirname = path.dirname(fileURLToPath(import.meta.url));

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-para-indicadores-1234567890';
process.env.ADMIN_API_TOKEN = process.env.ADMIN_API_TOKEN || 'test-admin-token';

const EMPRESA = '11111111-1111-4111-8111-111111111111';
const OTRO = '33333333-3333-4333-8333-333333333333';

let guardado = {};
let escrituras = [];

const prismaFalso = {
  usuario: {
    // La revision de sesion pide "activo"; los permisos piden el usuario.
    findUnique: async ({ select } = {}) => (select?.activo && !select.accesoIndicadores ? { activo: true } : guardado),
    update: async (args) => { escrituras.push(args); return { ...guardado, ...args.data, nombre: 'X', email: 'x@x.cl' }; },
  },
  empresa: { findUnique: async () => ({ id: EMPRESA, razonSocial: 'X' }) },
  indicePrevisional: {
    upsert: async (args) => { escrituras.push(args); return args.create; },
    findUnique: async () => null,
    findMany: async () => [],
  },
};

const compartido = require(path.join(dirname, '..', 'shared.js'));
const jwt = require('jsonwebtoken');
const token = (rol) => jwt.sign({ id: 'u-test', email: 't@t.cl', rol, empresaId: rol === 'admin' ? null : EMPRESA }, process.env.JWT_SECRET, { expiresIn: '1h' });
const request = require('supertest');
let app;

beforeAll(() => {
  Object.defineProperty(compartido, 'prisma', { value: prismaFalso, writable: true });
  compartido.auditLog = async () => {};
  app = require('../app');
});

beforeEach(() => {
  escrituras = [];
  guardado = { id: 'u-test', rol: 'supervisor', empresaId: EMPRESA, activo: true, accesoIndicadores: false };
});

const indice = { periodo: '2026-12', valorUf: 41000, valorUtm: 72000, sueldoMinimo: 553553, tasaSis: 0.018 };
const guardar = (rol) => request(app).post('/api/indices-previsionales').set('Authorization', `Bearer ${token(rol)}`).send(indice);
const permiso = (rol) => request(app).get('/api/indices-previsionales/permiso').set('Authorization', `Bearer ${token(rol)}`);

describe('Cargar indicadores Previred', () => {
  it('un supervisor sin autorizacion no puede, ni leyendo un PDF', async () => {
    expect((await guardar('supervisor')).status).toBe(403);
    const pdf = await request(app).post('/api/indices-previsionales/leer-pdf').set('Authorization', `Bearer ${token('supervisor')}`);
    expect(pdf.status).toBe(403);
    expect((await permiso('supervisor')).body).toEqual({ puedeCargar: false });
    expect(escrituras).toEqual([]);
  });

  it('autorizado por el administrador, puede', async () => {
    guardado.accesoIndicadores = true;
    expect((await permiso('supervisor')).body).toEqual({ puedeCargar: true });
    expect((await guardar('supervisor')).status).toBe(201);
    expect(escrituras).toHaveLength(1);
  });

  it('un usuario desactivado pierde el permiso aunque conserve su sesion', async () => {
    Object.assign(guardado, { accesoIndicadores: true, activo: false });
    expect((await guardar('supervisor')).status).toBe(403);
  });

  it('el administrador siempre puede', async () => {
    expect((await guardar('admin')).status).toBe(201);
  });
});

describe('Dar el permiso', () => {
  const cambiar = (rol, body) => request(app).patch('/api/usuarios/' + OTRO).set('Authorization', `Bearer ${token(rol)}`).send(body);

  it('un supervisor no puede darlo', async () => {
    guardado.rol = 'contador';
    const res = await cambiar('supervisor', { accesoIndicadores: true });
    expect(res.status).toBe(403);
    expect(escrituras).toEqual([]);
  });

  it('un supervisor no puede modificar a quien lo tiene', async () => {
    Object.assign(guardado, { rol: 'contador', accesoIndicadores: true });
    const res = await request(app).patch(`/api/usuarios/${OTRO}/password`).set('Authorization', `Bearer ${token('supervisor')}`).send({ password: 'clave-de-prueba-123' });
    expect(res.status).toBe(403);
    expect(escrituras).toEqual([]);
  });

  it('el administrador si', async () => {
    const res = await cambiar('admin', { accesoIndicadores: true });
    expect(res.status).toBe(200);
    expect(escrituras[0].data.accesoIndicadores).toBe(true);
  });
});
