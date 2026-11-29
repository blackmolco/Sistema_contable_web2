// Un token vigente no basta: si desactivan al usuario o le cambian el acceso,
// deja de valer. Sin base de datos.
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-para-sesiones-1234567890';
process.env.ADMIN_API_TOKEN = process.env.ADMIN_API_TOKEN || 'test-admin-token';

const jwt = require('jsonwebtoken');
const request = require('supertest');

let guardado;
let consultas;
const prismaFalso = {
  usuario: { findUnique: async () => { consultas++; if (guardado instanceof Error) throw guardado; return guardado; } },
  cuenta: { count: async () => 0, findMany: async () => [] },
};

const compartido = require('../shared');
let app;
let olvidarUsuario;

beforeAll(() => {
  Object.defineProperty(compartido, 'prisma', { value: prismaFalso, writable: true });
  compartido.auditLog = async () => {};
  app = require('../app');
  ({ olvidarUsuario } = require('../services/estadoSesion'));
});

const claims = { id: 'u1', email: 'a@t.cl', rol: 'contador', empresaId: 'e1', accesoRemuneraciones: true };
const fila = (extra) => ({ activo: true, rol: 'contador', empresaId: 'e1', accesoRemuneraciones: true, ...extra });
beforeEach(() => { guardado = fila(); consultas = 0; olvidarUsuario('u1'); });

const pedir = () => request(app).get('/api/cuentas?empresaId=e1')
  .set('Authorization', `Bearer ${jwt.sign(claims, process.env.JWT_SECRET, { expiresIn: '1h' })}`);

describe('sesion contra la base', () => {
  it('un usuario activo y sin cambios entra', async () => {
    expect((await pedir()).status).toBe(200);
  });

  it('un usuario desactivado queda fuera aunque su token no haya vencido', async () => {
    guardado = fila({ activo: false });
    expect((await pedir()).status).toBe(401);
  });

  it('un usuario eliminado queda fuera', async () => {
    guardado = null;
    expect((await pedir()).status).toBe(401);
  });

  it.each([
    ['el rol', { rol: 'usuario' }],
    ['la empresa', { empresaId: 'e2' }],
    ['el permiso de remuneraciones', { accesoRemuneraciones: false }],
  ])('si le cambian %s debe renovar el token', async (_n, cambio) => {
    guardado = fila(cambio);
    expect((await pedir()).status).toBe(403);
  });

  it('no consulta la base en cada peticion', async () => {
    await pedir();
    await pedir();
    expect(consultas).toBe(1);
  });

  it('si no puede comprobar la sesion no deja pasar', async () => {
    guardado = new Error('base caida');
    expect((await pedir()).status).toBe(503);
  });
});
