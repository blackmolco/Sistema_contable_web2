// Un mes cerrado no cambia, y lo que tiene comprobante vigente no se edita ni
// se borra por separado. Sin base de datos.
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const dirname = path.dirname(fileURLToPath(import.meta.url));

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-para-mes-cerrado-1234567890';
process.env.ADMIN_API_TOKEN = process.env.ADMIN_API_TOKEN || 'test-admin-token';

const EMPRESA = '11111111-1111-4111-8111-111111111111';
const jwt = require('jsonwebtoken');
const request = require('supertest');

let datos;
let escrituras;
let mesCerrado;

const tabla = (nombre) => ({
  findUnique: async ({ where }) => datos[nombre].find(f => f.id === where.id) ?? null,
  findFirst: async ({ where }) => datos[nombre].find(f => Object.entries(where).every(([k, v]) => f[k] === v)) ?? null,
  create: async ({ data }) => { escrituras.push(`crear ${nombre}`); return { ...data }; },
  update: async ({ where, data }) => { escrituras.push(`cambiar ${nombre}`); return { ...datos[nombre].find(f => f.id === where.id), ...data, detalles: [] }; },
  delete: async () => { escrituras.push(`borrar ${nombre}`); return {}; },
  updateMany: async () => ({ count: 0 }),
});

const prismaFalso = {
  usuario: { findUnique: async () => ({ activo: true }) },
  asientoContable: tabla('asientos'),
  documentoTributario: tabla('documentos'),
  honorario: tabla('honorarios'),
  periodoContable: {
    findUnique: async ({ where: { empresaId_anio_mes: k } }) =>
      (`${k.anio}-${String(k.mes).padStart(2, '0')}` === mesCerrado ? { estado: 'cerrado' } : null),
  },
  $transaction: async (fn) => fn(prismaFalso),
};

const compartido = require(path.join(dirname, '..', 'shared.js'));
let app;

beforeAll(() => {
  compartido.prisma = prismaFalso;
  Object.defineProperty(compartido, 'prisma', { value: prismaFalso, writable: true });
  compartido.auditLog = async () => {};
  app = require('../app');
});

const fecha = new Date('2026-05-10T00:00:00Z');
const documento = (extra) => ({
  empresaId: EMPRESA, tipo: 'factura', folio: 1, tipoTransaccion: 'venta', rutEmisor: '22.222.222-2', rutReceptor: '11.111.111-1',
  razonSocialReceptor: 'Cliente', fechaEmision: fecha, montoNeto: 100, montoExento: 0, iva: 19, montoTotal: 119, estado: 'emitido', asientoId: null, ...extra,
});
const honorario = (extra) => ({
  empresaId: EMPRESA, rut: '11.111.111-1', nombre: 'Ana', periodo: '2026-05', montoBruto: 100, retencion: 10, montoLiquido: 90, estado: 'pendiente', asientoId: null, ...extra,
});

beforeEach(() => {
  escrituras = [];
  mesCerrado = null;
  datos = {
    asientos: [
      { id: 'borrador', empresaId: EMPRESA, estado: 'pendiente', fecha, numero: 1 },
      { id: 'vigente', empresaId: EMPRESA, estado: 'contabilizado', fecha, numero: 2 },
      { id: 'anulado', empresaId: EMPRESA, estado: 'anulado', fecha, numero: 3 },
    ],
    documentos: [
      documento({ id: 'libre' }),
      documento({ id: 'con-asiento', folio: 2, asientoId: 'vigente' }),
      documento({ id: 'ya-anulado', folio: 3, estado: 'anulado', asientoId: 'anulado' }),
    ],
    honorarios: [honorario({ id: 'h-libre' }), honorario({ id: 'h-asiento', asientoId: 'vigente' })],
  };
});

const token = jwt.sign({ id: 'a', email: 'a@t.cl', rol: 'admin', empresaId: null }, process.env.JWT_SECRET, { expiresIn: '1h' });
const pedir = (metodo, url, cuerpo) => request(app)[metodo](url).set('Authorization', `Bearer ${token}`).send(cuerpo);
const DOCS = '/api/documentosTributarios';
const nuevo = (extra) => ({ ...documento(extra), asientoId: undefined, fechaEmision: '2026-05-10' });

describe('mes cerrado', () => {
  beforeEach(() => { mesCerrado = '2026-05'; });

  it.each([
    ['contabilizar un borrador', 'put', '/api/asientos/borrador', { estado: 'contabilizado' }],
    ['anular un comprobante', 'put', '/api/asientos/vigente', { estado: 'anulado' }],
    ['borrar un borrador', 'delete', '/api/asientos/borrador'],
    ['borrar un documento', 'delete', `${DOCS}/libre`],
    ['cambiar el monto de un documento', 'put', `${DOCS}/libre`, { montoNeto: 500 }],
    ['sacar un documento del mes', 'put', `${DOCS}/libre`, { fechaEmision: '2026-06-10' }],
    ['borrar un honorario', 'delete', '/api/honorarios/h-libre'],
    ['cambiar el monto de un honorario', 'put', '/api/honorarios/h-libre', { montoBruto: 500 }],
  ])('no permite %s', async (_n, metodo, url, cuerpo) => {
    const res = await pedir(metodo, url, cuerpo);
    expect(res.status).toBe(409);
    expect(res.body.error).toContain('05/2026');
    expect(escrituras).toEqual([]);
  });

  it('si permite marcar como pagado un honorario de ese mes', async () => {
    const { asientoId: _a, empresaId, ...reenvio } = honorario({});
    const res = await pedir('put', '/api/honorarios/h-asiento', { ...reenvio, estado: 'pagado', fechaPago: '2026-06-05' });
    expect(res.status).toBe(200);
  });

  it('no permite registrar un documento nuevo en ese mes', async () => {
    const res = await pedir('post', DOCS, nuevo({ folio: 99 }));
    expect(res.status).toBe(409);
    expect(escrituras).toEqual([]);
  });
});

describe('mes abierto', () => {
  it('permite contabilizar, y borrar un documento sin comprobante', async () => {
    expect((await pedir('put', '/api/asientos/borrador', { estado: 'contabilizado' })).status).toBe(200);
    expect((await pedir('delete', `${DOCS}/libre`)).status).toBe(200);
  });

  it.each([
    ['borrar un documento', 'delete', `${DOCS}/con-asiento`],
    ['cambiar su monto', 'put', `${DOCS}/con-asiento`, { montoTotal: 500 }],
    ['anularlo por separado', 'put', `${DOCS}/con-asiento`, { estado: 'anulado' }],
    ['borrar un honorario', 'delete', '/api/honorarios/h-asiento'],
    ['cambiar el monto del honorario', 'put', '/api/honorarios/h-asiento', { montoBruto: 500 }],
  ])('con comprobante vigente no permite %s', async (_n, metodo, url, cuerpo) => {
    const res = await pedir(metodo, url, cuerpo);
    expect(res.status).toBe(409);
    expect(res.body.error).toContain('comprobante #2');
    expect(escrituras).toEqual([]);
  });

  it('un documento anulado (con su comprobante anulado) se puede borrar', async () => {
    expect((await pedir('delete', `${DOCS}/ya-anulado`)).status).toBe(200);
  });

  it('un folio repetido ya no pisa el documento anterior', async () => {
    const res = await pedir('post', DOCS, nuevo({ id: 'otro-id', folio: 1 }));
    expect(res.status).toBe(409);
    expect(res.body.error).toContain('Ya existe');
    expect(escrituras).toEqual([]);
  });

  it('un documento anulado se puede volver a ingresar', async () => {
    const res = await pedir('post', DOCS, nuevo({ id: 'otro-id', folio: 3, estado: 'emitido' }));
    expect(res.status).toBe(201);
    expect(res.body.asientoId).toBeNull();
  });
});
