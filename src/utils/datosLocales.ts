// Datos de tesorería e inventario que versiones anteriores dejaron solo en este
// navegador. Se ofrecen para subirlos; nunca se borran, se archivan.
import type { FlujoCaja, ProductoInventario } from '../stores';

export const CLAVE_TESORERIA = 'tesoreria-storage';
export const CLAVE_INVENTARIO = 'inventario-storage';

function leerEstado(clave: string): Record<string, unknown> {
  try {
    return JSON.parse(localStorage.getItem(clave) || '{}')?.state ?? {};
  } catch {
    return {};
  }
}

/** Sin los movimientos que inventaba la antigua "conexión bancaria" simulada. */
export function movimientosReales(movimientos: FlujoCaja[]): FlujoCaja[] {
  return movimientos.filter((m) => m.categoria !== 'Sincronizado Fintoc' && m.monto > 0 && Boolean(m.descripcion));
}

// Productos de ejemplo que se cargaban solos en cada equipo.
const EJEMPLOS: Record<string, string> = {
  prod_001: 'Notebook Profesional', prod_002: 'Resma Papel A4',
  prod_003: 'Mouse Inalambrico', prod_004: 'Cable HDMI 2m',
};

export function productosReales(productos: ProductoInventario[]): ProductoInventario[] {
  return productos.filter((p) => EJEMPLOS[p.id] !== p.nombre && p.activo !== false);
}

export const movimientosLocales = () => movimientosReales((leerEstado(CLAVE_TESORERIA).flujoCaja as FlujoCaja[]) ?? []);
export const productosLocales = () => productosReales((leerEstado(CLAVE_INVENTARIO).productos as ProductoInventario[]) ?? []);

/** Deja una copia aparte y retira el aviso. */
export function archivarDatosLocales(clave: string) {
  try {
    const actual = localStorage.getItem(clave);
    if (actual) localStorage.setItem(`${clave}-archivado-${Date.now()}`, actual);
    localStorage.removeItem(clave);
  } catch { /* sin almacenamiento local no hay nada que archivar */ }
}

/** Tras una subida parcial deja solo lo que falta, para no duplicar al reintentar. */
export function conservarPendientes(clave: string, campo: 'flujoCaja' | 'productos', pendientes: unknown[]) {
  try {
    localStorage.setItem(clave, JSON.stringify({ state: { ...leerEstado(clave), [campo]: pendientes }, version: 0 }));
  } catch { /* ver arriba */ }
}
