// Tesorería e inventario en el servidor (antes quedaban solo en el navegador).
import { apiFetch } from './httpClient';
import { getEmpresaActivaId } from '../utils/empresaStorage';
import type { FlujoCaja, ProductoInventario } from '../stores';

/** El servidor entrega como máximo 100 filas por página. */
async function todas(ruta: string): Promise<Record<string, unknown>[]> {
  const filas: Record<string, unknown>[] = [];
  const empresaId = encodeURIComponent(getEmpresaActivaId());
  for (let pagina = 1, total = 1; pagina <= total; pagina++) {
    const r = await apiFetch<{ data: Record<string, unknown>[]; pagination?: { totalPages: number } }>(
      `${ruta}?empresaId=${empresaId}&page=${pagina}&limit=100`,
    );
    filas.push(...(r.data ?? []));
    total = r.pagination?.totalPages ?? 1;
  }
  return filas;
}

// ---------- Tesorería ----------
const aMovimiento = (r: Record<string, unknown>): FlujoCaja => ({
  id: r.id as string,
  fecha: String(r.fecha).slice(0, 10),
  tipo: r.tipo as FlujoCaja['tipo'],
  categoria: (r.categoria as string) || '',
  descripcion: (r.descripcion as string) || '',
  monto: Number(r.monto) || 0,
  origen: r.origen as FlujoCaja['origen'],
  estado: r.estado as FlujoCaja['estado'],
});

const cuerpoMovimiento = (m: Omit<FlujoCaja, 'id'>) => ({
  fecha: m.fecha.slice(0, 10),
  tipo: m.tipo,
  categoria: m.categoria || 'Operacional',
  descripcion: m.descripcion,
  monto: m.monto,
  origen: m.origen,
  estado: m.estado,
});

export const fetchMovimientos = async () => (await todas('/api/tesoreria')).map(aMovimiento);

export const crearMovimiento = async (m: Omit<FlujoCaja, 'id'>) => aMovimiento(await apiFetch('/api/tesoreria', {
  method: 'POST', body: JSON.stringify({ ...cuerpoMovimiento(m), empresaId: getEmpresaActivaId() }),
}));

export const editarMovimiento = async (id: string, m: Omit<FlujoCaja, 'id'>) => aMovimiento(await apiFetch(`/api/tesoreria/${id}`, {
  method: 'PUT', body: JSON.stringify(cuerpoMovimiento(m)),
}));

export const borrarMovimiento = (id: string) => apiFetch(`/api/tesoreria/${id}`, { method: 'DELETE' });

export const fetchSaldoInicial = async () => (await apiFetch<{ saldoInicial: number }>(
  `/api/tesoreria/saldo?empresaId=${encodeURIComponent(getEmpresaActivaId())}`,
)).saldoInicial || 0;

export const guardarSaldoInicial = (saldoInicial: number) => apiFetch('/api/tesoreria/saldo', {
  method: 'PUT', body: JSON.stringify({ empresaId: getEmpresaActivaId(), saldoInicial }),
});

// ---------- Inventario ----------
const aProducto = (r: Record<string, unknown>): ProductoInventario => ({
  id: r.id as string,
  codigo: r.codigo as string,
  nombre: r.nombre as string,
  descripcion: (r.descripcion as string) || '',
  categoria: r.categoria as string,
  unidad: (r.unidad as string) || 'UND',
  precioCosto: Number(r.precioCosto) || 0,
  precioVenta: Number(r.precioVenta) || 0,
  stockActual: Number(r.stockActual) || 0,
  stockMinimo: Number(r.stockMinimo) || 0,
  ubicacion: (r.ubicacion as string) || undefined,
  proveedor: (r.proveedor as string) || undefined,
  activo: r.activo !== false,
});

const cuerpoProducto = ({ codigo, nombre, descripcion, categoria, unidad, precioCosto, precioVenta, stockActual, stockMinimo, ubicacion, proveedor, activo }: Omit<ProductoInventario, 'id'>) => ({
  codigo, nombre, descripcion: descripcion || '', categoria, unidad: unidad || 'UND',
  precioCosto, precioVenta, stockActual, stockMinimo, ubicacion: ubicacion || null, proveedor: proveedor || null, activo,
});

export const fetchProductos = async () => (await todas('/api/inventario')).map(aProducto);

export const crearProducto = async (p: Omit<ProductoInventario, 'id'>) => aProducto(await apiFetch('/api/inventario', {
  method: 'POST', body: JSON.stringify({ ...cuerpoProducto(p), empresaId: getEmpresaActivaId() }),
}));

export const editarProducto = async (id: string, p: Omit<ProductoInventario, 'id'>) => aProducto(await apiFetch(`/api/inventario/${id}`, {
  method: 'PUT', body: JSON.stringify(cuerpoProducto(p)),
}));

export const borrarProducto = (id: string) => apiFetch(`/api/inventario/${id}`, { method: 'DELETE' });
