// src/services/apiSync.ts
// Helpers para sincronizar datos entre contextos locales y la API REST.

import { apiFetch } from './httpClient';
import { getToken } from './apiAuth';
import { Cuenta, AsientoContable, Trabajador, DocumentoTributario, Honorario, Entidad } from '../types';
import type { Empresa } from '../stores/appStore';

export function isAuthenticated(): boolean {
  return !!getToken();
}

export function getEmpresaActivaId(): string | null {
  try {
    const raw = localStorage.getItem('app-storage');
    if (raw) return JSON.parse(raw)?.state?.empresaActiva?.id || null;
  } catch { /* ignore */ }
  return null;
}

interface PaginatedResponse<T> {
  data: T[];
  // El backend devuelve los metadatos anidados bajo `pagination`.
  pagination?: { page: number; limit: number; total: number; totalPages: number };
  // Forma plana, por si algún endpoint la usa.
  totalPages?: number;
}

async function fetchAll<T>(path: string, params: Record<string, string> = {}): Promise<T[]> {
  const results: T[] = [];
  let page = 1;
  let totalPages = 1;

  while (page <= totalPages) {
    const qs = new URLSearchParams({ ...params, page: String(page), limit: '500' }).toString();
    const res = await apiFetch<PaginatedResponse<T>>(`${path}?${qs}`);
    results.push(...(res.data ?? []));
    // Antes se leía res.totalPages, que siempre venía undefined (los metadatos
    // van dentro de res.pagination): quedaba en 1 y solo se traía la primera
    // página. Como el backend topa el limit en 100, nunca se cargaban más de
    // 100 registros de nada — cuentas, asientos, documentos, todo truncado.
    totalPages = res.pagination?.totalPages ?? res.totalPages ?? 1;
    page++;
    if (page > totalPages) break;
  }
  return results;
}

// ============ EMPRESAS ============

export async function fetchEmpresas(): Promise<Empresa[]> {
  const rows = await apiFetch<Record<string, unknown>[]>('/api/empresas');
  return (rows || []).map(r => ({
    id: r.id as string,
    rut: r.rut as string,
    razonSocial: r.razonSocial as string,
    nombreFantasia: (r.nombreFantasia as string) || (r.razonSocial as string) || '',
    giro: (r.giro as string) || '',
    direccion: (r.direccion as string) || '',
    comuna: (r.comuna as string) || '',
    ciudad: (r.ciudad as string) || '',
    email: (r.email as string) || '',
    telefono: (r.telefono as string) || '',
    representanteLegal: (r.representanteLegal as string) || undefined,
    rutRepresentante: (r.rutRepresentante as string) || undefined,
    logo: (r.logo as string) || undefined,
    activa: (r.activo as boolean) ?? true,
  }));
}

export async function saveEmpresa(e: Empresa): Promise<void> {
  await apiFetch('/api/empresas', {
    method: 'POST',
    body: JSON.stringify({
      id: e.id,
      rut: e.rut,
      razonSocial: e.razonSocial,
      nombreFantasia: e.nombreFantasia || null,
      giro: e.giro || null,
      direccion: e.direccion || null,
      comuna: e.comuna || null,
      ciudad: e.ciudad || null,
      telefono: e.telefono || null,
      email: e.email || null,
      representanteLegal: e.representanteLegal || null,
      rutRepresentante: e.rutRepresentante || null,
      logo: e.logo || null,
    }),
  });
}

export async function deleteEmpresa(id: string): Promise<void> {
  await apiFetch(`/api/empresas/${id}`, { method: 'DELETE' });
}

// ============ CUENTAS ============

export async function fetchCuentas(): Promise<Cuenta[]> {
  const empresaId = getEmpresaActivaId();
  const params = empresaId ? { empresaId } : {};
  const rows = await fetchAll<Record<string, unknown>>('/api/cuentas', params);
  return rows.map(r => ({
    id: r.id as string,
    codigo: r.codigo as string,
    nombre: r.nombre as string,
    tipo: r.tipo as Cuenta['tipo'],
    naturaleza: (r.naturaleza as Cuenta['naturaleza']) || 'deudora',
    permiteMovimiento: (r.permiteMovimiento as boolean) ?? true,
    nivel: (r.nivel as number) ?? 1,
    padreId: (r.padreId as string) || undefined,
    descripcion: (r.descripcion as string) || undefined,
    refSII: (r.refSII as string) || undefined,
    requiereAuxiliar: (r.requiereAuxiliar as boolean) ?? false,
    tipoAuxiliar: (r.tipoAuxiliar as Cuenta['tipoAuxiliar']) || undefined,
  }));
}

export async function saveCuenta(cuenta: Cuenta): Promise<void> {
  if (!isAuthenticated()) return;
  await apiFetch('/api/cuentas', {
    method: 'POST',
    body: JSON.stringify({
      id: cuenta.id,
      codigo: cuenta.codigo,
      nombre: cuenta.nombre,
      tipo: cuenta.tipo,
      naturaleza: cuenta.naturaleza,
      permiteMovimiento: cuenta.permiteMovimiento,
      nivel: cuenta.nivel ?? 1,
      padreId: cuenta.padreId || null,
      descripcion: cuenta.descripcion || null,
      refSII: cuenta.refSII || null,
      afectaIva: false,
      requiereAuxiliar: cuenta.requiereAuxiliar ?? false,
      tipoAuxiliar: cuenta.tipoAuxiliar || null,
      empresaId: getEmpresaActivaId(),
    }),
  });
}

export async function updateCuenta(cuenta: Cuenta): Promise<void> {
  await apiFetch(`/api/cuentas/${cuenta.id}`, {
    method: 'PUT',
    body: JSON.stringify({
      codigo: cuenta.codigo,
      nombre: cuenta.nombre,
      tipo: cuenta.tipo,
      naturaleza: cuenta.naturaleza,
      permiteMovimiento: cuenta.permiteMovimiento,
      nivel: cuenta.nivel ?? 1,
      padreId: cuenta.padreId || null,
      descripcion: cuenta.descripcion || null,
      refSII: cuenta.refSII || null,
      requiereAuxiliar: cuenta.requiereAuxiliar ?? false,
      tipoAuxiliar: cuenta.tipoAuxiliar || null,
    }),
  });
}

export async function deleteCuenta(id: string): Promise<void> {
  await apiFetch(`/api/cuentas/${id}`, { method: 'DELETE' });
}

// ============ ENTIDADES (clientes / proveedores / prestadores) ============

export async function fetchEntidades(): Promise<Entidad[]> {
  const empresaId = getEmpresaActivaId();
  const params = empresaId ? { empresaId } : {};
  const rows = await fetchAll<Record<string, unknown>>('/api/entidades', params);
  return rows.map(r => ({
    id: r.id as string,
    rut: r.rut as string,
    razonSocial: r.razonSocial as string,
    giro: (r.giro as string) || undefined,
    direccion: (r.direccion as string) || undefined,
    comuna: (r.comuna as string) || undefined,
    ciudad: (r.ciudad as string) || undefined,
    email: (r.email as string) || undefined,
    tipo: (r.tipo as Entidad['tipo']) || 'ambos',
    cuentaDefaultId: (r.cuentaDefaultId as string) || undefined,
    activo: (r.activo as boolean) ?? true,
  }));
}

export async function saveEntidad(entidad: Entidad): Promise<void> {
  if (!isAuthenticated()) return;
  await apiFetch('/api/entidades', {
    method: 'POST',
    body: JSON.stringify({
      id: entidad.id,
      rut: entidad.rut,
      razonSocial: entidad.razonSocial,
      giro: entidad.giro || null,
      direccion: entidad.direccion || null,
      comuna: entidad.comuna || null,
      ciudad: entidad.ciudad || null,
      email: entidad.email || null,
      tipo: entidad.tipo,
      cuentaDefaultId: entidad.cuentaDefaultId || null,
      empresaId: getEmpresaActivaId(),
    }),
  });
}

export async function updateEntidad(entidad: Entidad): Promise<void> {
  await apiFetch(`/api/entidades/${entidad.id}`, {
    method: 'PUT',
    body: JSON.stringify({
      rut: entidad.rut,
      razonSocial: entidad.razonSocial,
      giro: entidad.giro || null,
      direccion: entidad.direccion || null,
      comuna: entidad.comuna || null,
      ciudad: entidad.ciudad || null,
      email: entidad.email || null,
      tipo: entidad.tipo,
      cuentaDefaultId: entidad.cuentaDefaultId || null,
    }),
  });
}

export async function deleteEntidad(id: string): Promise<void> {
  await apiFetch(`/api/entidades/${id}`, { method: 'DELETE' });
}

export interface BulkEntidadFila {
  rut: string;
  razonSocial: string;
  cuentaId?: string;
}

export interface BulkEntidadResultado {
  rut: string;
  razonSocial: string;
  ok: boolean;
  error?: string;
  actualizado?: boolean;
}

// Carga masiva de proveedores (o clientes) con su cuenta contable asociada
// — no importa si el rut viene con puntos o sin puntos, el servidor lo
// normaliza antes de guardar/buscar (ver backend/lib/rut.js).
export async function bulkUpsertEntidades(filas: BulkEntidadFila[], tipo: Entidad['tipo'] = 'proveedor'): Promise<BulkEntidadResultado[]> {
  const data = await apiFetch<{ resultados: BulkEntidadResultado[] }>('/api/entidades/bulk', {
    method: 'POST',
    body: JSON.stringify({ empresaId: getEmpresaActivaId(), tipo, filas }),
  });
  return data.resultados;
}

// ============ ASIENTOS ============

const estadoToBackend: Record<string, string> = {
  // Compatibilidad de lectura/escritura con respaldos antiguos.
  aprobado: 'contabilizado',
  // Sin esta linea todo lo guardado como contabilizado llegaba como pendiente.
  contabilizado: 'contabilizado',
  pendiente: 'pendiente',
  anulado: 'anulado',
};
const estadoFromBackend: Record<string, AsientoContable['estado']> = {
  contabilizado: 'contabilizado',
  pendiente: 'pendiente',
  anulado: 'anulado',
};

export async function fetchAsientos(): Promise<AsientoContable[]> {
  const empresaId = getEmpresaActivaId();
  const params = empresaId ? { empresaId } : {};
  const rows = await fetchAll<Record<string, unknown>>('/api/asientos', params);
  return rows.map(r => {
    const detalles = ((r.detalles as Record<string, unknown>[]) || []).map(d => ({
      id: d.id as string,
      cuentaId: (d.cuentaId as string) || '',
      cuentaCodigo: (d.cuentaCodigo as string) || '',
      cuentaNombre: (d.cuentaNombre as string) || '',
      debe: d.debe as number,
      haber: d.haber as number,
      rutAuxiliar: (d.rutAuxiliar as string) || undefined,
      nombreAuxiliar: (d.nombreAuxiliar as string) || undefined,
      documentoId: (d.documentoId as string) || undefined,
    }));
    const totalDebe = detalles.reduce((s, d) => s + d.debe, 0);
    const totalHaber = detalles.reduce((s, d) => s + d.haber, 0);
    return {
      id: r.id as string,
      numero: r.numero as number,
      fecha: (r.fecha as string).substring(0, 10),
      glosa: r.glosa as string,
      detalles,
      totalDebe,
      totalHaber,
      estado: estadoFromBackend[r.estado as string] ?? 'pendiente',
      tipo: (r.tipo as string) || undefined,
    };
  });
}

const BACKEND_ESTADO_ASIENTO = ['pendiente', 'contabilizado', 'anulado'] as const;

const SIN_SESION = 'Tu sesión terminó. Vuelve a ingresar y guarda de nuevo.';

/** Devuelve el id y el número que asignó el servidor. */
export async function saveAsiento(asiento: AsientoContable): Promise<{ id: string; numero: number }> {
  if (!isAuthenticated()) throw new Error(SIN_SESION);
  const estadoMapped = estadoToBackend[asiento.estado] ?? 'pendiente';
  const estado = (BACKEND_ESTADO_ASIENTO as readonly string[]).includes(estadoMapped) ? estadoMapped : 'pendiente';
  const fecha = toValidFecha(asiento.fecha);
  const detalles = asiento.detalles.map(d => ({
    cuentaId: d.cuentaId || null,
    cuentaCodigo: d.cuentaCodigo || null,
    cuentaNombre: d.cuentaNombre || null,
    debe: isFinite(d.debe) ? d.debe : 0,
    haber: isFinite(d.haber) ? d.haber : 0,
    rutAuxiliar: d.rutAuxiliar || null,
    nombreAuxiliar: d.nombreAuxiliar || null,
    documentoId: d.documentoId || null,
  })).filter(d => d.debe >= 0 && d.haber >= 0);
  if (detalles.length === 0) throw new Error('El comprobante no tiene líneas.');
  const guardado = await apiFetch<{ id?: string; numero?: number }>('/api/asientos', {
    method: 'POST',
    body: JSON.stringify({
      id: asiento.id,
      numero: asiento.numero || 1,
      fecha,
      glosa: asiento.glosa?.length >= 2 ? asiento.glosa : `Asiento ${asiento.numero || 1}`,
      estado,
      tipo: asiento.tipo || null,
      empresaId: getEmpresaActivaId(),
      detalles,
    }),
  });
  return { id: guardado?.id || asiento.id, numero: guardado?.numero ?? asiento.numero };
}

export async function updateAsientoEstado(id: string, estado: string): Promise<void> {
  await apiFetch(`/api/asientos/${id}`, {
    method: 'PUT',
    body: JSON.stringify({ estado: estadoToBackend[estado] ?? estado }),
  });
}

export async function deleteAsiento(id: string): Promise<void> {
  await apiFetch(`/api/asientos/${id}`, { method: 'DELETE' });
}

export async function reversarAsiento(id: string, fecha: string, motivo: string): Promise<void> {
  await apiFetch(`/api/asientos/${id}/reversar`, { method: 'POST', body: JSON.stringify({ fecha, motivo }) });
}

export async function corregirAsiento(id: string, asiento: AsientoContable, motivo: string): Promise<void> {
  await apiFetch(`/api/asientos/${id}/corregir`, {
    method: 'POST',
    body: JSON.stringify({ fecha: toValidFecha(asiento.fecha), glosa: asiento.glosa, detalles: asiento.detalles, motivo }),
  });
}

export interface AplicacionPagoCobro {
  documentoId: string;
  rut: string;
  nombre: string;
  cuentaControlId: string;
  monto: number;
}

export async function aplicarPagoCobro(data: {
  fecha: string;
  cuentaMedioId: string;
  glosa?: string;
  aplicaciones: AplicacionPagoCobro[];
}): Promise<void> {
  const empresaId = getEmpresaActivaId();
  if (!empresaId) throw new Error('Seleccione una empresa');
  await apiFetch('/api/cuenta-corriente/aplicar', {
    method: 'POST',
    body: JSON.stringify({ ...data, empresaId }),
  });
}

// ============ TRABAJADORES ============

const contratoToBackend: Record<string, string> = {
  plazo: 'plazo_fijo',
  indefinido: 'indefinido',
  honorarios: 'honorarios',
};
const contratoFromBackend: Record<string, Trabajador['tipoContrato']> = {
  plazo_fijo: 'plazo',
  indefinido: 'indefinido',
  honorarios: 'honorarios',
};

export async function fetchTrabajadores(): Promise<Trabajador[]> {
  const empresaId = getEmpresaActivaId();
  const params = empresaId ? { empresaId } : {};
  const rows = await fetchAll<Record<string, unknown>>('/api/trabajadores', params);
  return rows.map(r => ({
    id: r.id as string,
    rut: r.rut as string,
    nombre: r.nombres as string,
    apellidos: r.apellidos as string,
    fechaNacimiento: r.fechaNacimiento ? (r.fechaNacimiento as string).substring(0, 10) : '',
    cargo: (r.cargo as string) || '',
    departamento: (r.departamento as string) || '',
    fechaIngreso: (r.fechaIngreso as string).substring(0, 10),
    fechaTermino: r.fechaTermino ? (r.fechaTermino as string).substring(0, 10) : undefined,
    tipoContrato: contratoFromBackend[r.tipoContrato as string] ?? 'indefinido',
    sueldoBase: r.sueldoBase as number,
    colacion: (r.colacion as number) || 0,
    movilizacion: (r.movilizacion as number) || 0,
    bonificacion: (r.bonificacion as number) || 0,
    afpId: r.afp as string,
    isapreId: (r.isapre as string) || 'fonasa',
    pensionado: false,
    cargaCivil: (r.cargasFamiliares as number) || 0,
    cargaMilitar: 0,
    estado: (r.estado as Trabajador['estado']) || 'activo',
  }));
}

export async function saveTrabajador(t: Trabajador): Promise<void> {
  if (!isAuthenticated()) return;
  await apiFetch('/api/trabajadores', {
    method: 'POST',
    body: JSON.stringify({
      id: t.id,
      empresaId: getEmpresaActivaId(),
      rut: t.rut,
      nombres: t.nombre,
      apellidos: t.apellidos,
      fechaNacimiento: t.fechaNacimiento || null,
      cargo: t.cargo || null,
      departamento: t.departamento || null,
      fechaIngreso: t.fechaIngreso,
      fechaTermino: t.fechaTermino || null,
      tipoContrato: contratoToBackend[t.tipoContrato] ?? t.tipoContrato,
      sueldoBase: t.sueldoBase,
      colacion: t.colacion || 0,
      movilizacion: t.movilizacion || 0,
      bonificacion: t.bonificacion || 0,
      afp: t.afpId,
      isapre: t.isapreId && t.isapreId !== 'fonasa' ? t.isapreId : null,
      saludPactado: 7,
      afc: 0,
      cargasFamiliares: (t.cargaCivil || 0) + (t.cargaMilitar || 0),
      estado: t.estado || 'activo',
    }),
  });
}

export async function updateTrabajador(t: Trabajador): Promise<void> {
  await apiFetch(`/api/trabajadores/${t.id}`, {
    method: 'PUT',
    body: JSON.stringify({
      rut: t.rut,
      nombres: t.nombre,
      apellidos: t.apellidos,
      fechaNacimiento: t.fechaNacimiento || null,
      cargo: t.cargo || null,
      departamento: t.departamento || null,
      fechaIngreso: t.fechaIngreso,
      fechaTermino: t.fechaTermino || null,
      tipoContrato: contratoToBackend[t.tipoContrato] ?? t.tipoContrato,
      sueldoBase: t.sueldoBase,
      colacion: t.colacion || 0,
      movilizacion: t.movilizacion || 0,
      bonificacion: t.bonificacion || 0,
      afp: t.afpId,
      isapre: t.isapreId && t.isapreId !== 'fonasa' ? t.isapreId : null,
      cargasFamiliares: (t.cargaCivil || 0) + (t.cargaMilitar || 0),
      estado: t.estado || 'activo',
    }),
  });
}

export async function deleteTrabajador(id: string): Promise<void> {
  await apiFetch(`/api/trabajadores/${id}`, { method: 'DELETE' });
}

// ============ DOCUMENTOS TRIBUTARIOS ============

const tipoDocToBackend: Record<string, string> = {
  factura: 'factura',
  factura_compra: 'compra',
  factura_exenta: 'factura_exenta',
  boleta: 'boleta',
  boleta_exenta: 'boleta',
  boleta_electronica: 'boleta',
  nota_credito: 'nota_credito',
  nota_debito: 'nota_debito',
  guia_despacho: 'guia_despacho',
};

const tipoDocFromBackend: Record<string, DocumentoTributario['tipo']> = {
  factura: 'factura',
  compra: 'factura_compra',
  factura_exenta: 'factura_exenta',
  boleta: 'boleta',
  nota_credito: 'nota_credito',
  nota_debito: 'nota_debito',
  guia_despacho: 'guia_despacho',
};

export async function fetchDocumentos(): Promise<DocumentoTributario[]> {
  const empresaId = getEmpresaActivaId();
  const params = empresaId ? { empresaId } : {};
  const rows = await fetchAll<Record<string, unknown>>('/api/documentosTributarios', params);
  return rows.map(r => ({
    id: r.id as string,
    tipo: tipoDocFromBackend[r.tipo as string] ?? (r.tipo as DocumentoTributario['tipo']),
    numero: r.folio as number,
    serie: '',
    fecha: (r.fechaEmision as string).substring(0, 10),
    fechaVencimiento: r.fechaVencimiento ? (r.fechaVencimiento as string).substring(0, 10) : undefined,
    receptor: {
      rut: r.rutReceptor as string,
      razonSocial: r.razonSocialReceptor as string,
      giro: (r.giroReceptor as string) || '',
      direccion: (r.direccionReceptor as string) || '',
      comuna: (r.comunaReceptor as string) || '',
      ciudad: '',
      contacto: '',
      email: '',
    },
    condicionesPago: '',
    detalles: [],
    subtotal: r.montoNeto as number,
    descuentoGlobal: 0,
    iva: r.iva as number,
    totalExento: (r.montoExento as number) || 0,
    total: r.montoTotal as number,
    neto: r.montoNeto as number,
    estado: (r.estado as DocumentoTributario['estado']) || 'emitido',
    libro: r.tipoTransaccion === 'compra' ? 'compras' : 'ventas',
    asientoId: (r.asientoId as string) || undefined,
    documentoReferenciaId: (r.documentoReferenciaId as string) || undefined,
  }));
}

// ============ INGRESO DE DOCUMENTOS (con asiento automático) ============

export interface IngresoDocumentoPayload {
  tipoDocumento: 'factura' | 'factura_exenta' | 'boleta' | 'boleta_exenta' | 'nota_credito' | 'nota_debito' | 'honorario';
  tipoTransaccion?: 'venta' | 'compra';
  folio?: number;
  fecha: string; // YYYY-MM-DD
  fechaVencimiento?: string;
  documentoReferenciaId?: string;
  periodo?: string; // YYYY-MM, solo honorarios
  entidad: { rut: string; razonSocial: string; giro?: string; direccion?: string; comuna?: string; ciudad?: string; email?: string; cuentaDefaultId?: string };
  neto?: number;
  exento?: number;
  iva?: number;
  total?: number;
  cuentaGastoId?: string;
  cuentaIngresoId?: string;
  cuentaHonorarioId?: string;
  origenImportacionSII?: boolean;
  montoBruto?: number;
  retencion?: number;
  montoLiquido?: number;
  importacionId?: string;
}

export interface IngresoDocumentoResultado {
  entidad: Entidad;
  documento: DocumentoTributario | Honorario;
  asiento: AsientoContable;
}

/**
 * Crea, en una sola transacción del servidor, la Entidad + el documento
 * (o la boleta de honorarios) + su asiento contable automático. A
 * diferencia del resto de esta app, esto NO es fire-and-forget: hay que
 * esperar la respuesta antes de considerar el documento guardado.
 */
export async function ingresoDocumento(payload: IngresoDocumentoPayload): Promise<IngresoDocumentoResultado> {
  return apiFetch<IngresoDocumentoResultado>('/api/ingreso-documentos', {
    method: 'POST',
    body: JSON.stringify({ ...payload, empresaId: getEmpresaActivaId() }),
  });
}

// ============ HISTORIAL DE IMPORTACIONES SII ============

export interface ImportacionSII {
  id: string;
  empresaId: string;
  tipo: 'venta' | 'compra' | 'honorario' | 'automatico';
  periodo?: string;
  nombreArchivo?: string;
  totalRegistros: number;
  nuevos: number;
  duplicados: number;
  errores: number;
  estado: 'procesando' | 'completada' | 'con_errores' | 'fallida' | 'revertida';
  detalleErrores?: string;
  createdAt: string;
}

export async function iniciarImportacionSII(payload: {
  tipo: ImportacionSII['tipo']; periodo?: string; nombreArchivo?: string; totalRegistros: number;
}): Promise<ImportacionSII> {
  return apiFetch<ImportacionSII>('/api/importaciones-sii', {
    method: 'POST',
    body: JSON.stringify({ ...payload, empresaId: getEmpresaActivaId() }),
  });
}

export async function finalizarImportacionSII(id: string, resultado: Pick<ImportacionSII, 'nuevos' | 'duplicados' | 'errores' | 'estado'> & { detalleErrores?: string }): Promise<ImportacionSII> {
  return apiFetch<ImportacionSII>(`/api/importaciones-sii/${id}`, {
    method: 'PUT', body: JSON.stringify(resultado),
  });
}

export async function fetchImportacionesSII(): Promise<ImportacionSII[]> {
  const empresaId = getEmpresaActivaId();
  return apiFetch<ImportacionSII[]>(`/api/importaciones-sii?empresaId=${encodeURIComponent(empresaId || '')}`);
}

export async function revertirImportacionSII(id: string): Promise<{ eliminados: number; asientosEliminados: number }> {
  return apiFetch<{ eliminados: number; asientosEliminados: number }>(`/api/importaciones-sii/${id}/revertir`, { method: 'POST' });
}

export async function cerrarImportacionInterrumpida(id: string): Promise<ImportacionSII> {
  return apiFetch<ImportacionSII>(`/api/importaciones-sii/${id}/cerrar`, { method: 'POST' });
}


const BACKEND_TIPO_ENUM = ['factura', 'factura_exenta', 'boleta', 'nota_credito', 'nota_debito', 'guia_despacho', 'compra'] as const;
const BACKEND_ESTADO_ENUM = ['emitido', 'recibido', 'pendiente', 'vencido', 'pagado', 'anulado'] as const;

function toValidRut(rut: string | undefined | null, fallback = '00.000.000-0'): string {
  return rut && rut.length >= 9 ? rut : fallback;
}

function toValidFecha(fecha: string | undefined | null): string {
  const s = (fecha || '').slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : new Date().toISOString().slice(0, 10);
}

function cuerpoDocumento(doc: DocumentoTributario, rutEmisor: string) {
  const tipoMapped = tipoDocToBackend[doc.tipo] ?? doc.tipo;
  const tipo = (BACKEND_TIPO_ENUM as readonly string[]).includes(tipoMapped) ? tipoMapped : 'factura';
  const estadoRaw = doc.estado === 'congelado' ? 'emitido' : (doc.estado || 'emitido');
  const estado = (BACKEND_ESTADO_ENUM as readonly string[]).includes(estadoRaw) ? estadoRaw : 'emitido';
  const razonSocial = doc.receptor?.razonSocial;
  return {
      tipo,
      empresaId: getEmpresaActivaId(),
      folio: doc.numero || 1,
      rutEmisor: toValidRut(rutEmisor),
      rutReceptor: toValidRut(doc.receptor?.rut),
      razonSocialReceptor: razonSocial && razonSocial.length >= 2 ? razonSocial.slice(0, 200) : 'Sin receptor',
      giroReceptor: doc.receptor?.giro || null,
      fechaEmision: toValidFecha(doc.fecha),
      fechaVencimiento: doc.fechaVencimiento ? toValidFecha(doc.fechaVencimiento) : null,
      montoNeto: doc.subtotal || doc.neto || 0,
      iva: doc.iva || 0,
      montoExento: doc.totalExento || 0,
      montoTotal: doc.total || 1,
      estado,
      tipoTransaccion: doc.libro === 'compras' ? 'compra' : 'venta',
      glosa: null,
      documentoReferenciaId: doc.documentoReferenciaId || null,
  };
}

export async function saveDocumento(doc: DocumentoTributario, rutEmisor: string): Promise<{ id: string }> {
  if (!isAuthenticated()) throw new Error(SIN_SESION);
  const guardado = await apiFetch<{ id?: string }>('/api/documentosTributarios', {
    method: 'POST',
    body: JSON.stringify({ id: doc.id, ...cuerpoDocumento(doc, rutEmisor) }),
  });
  return { id: guardado?.id || doc.id };
}

export async function updateDocumento(doc: DocumentoTributario, rutEmisor: string): Promise<void> {
  if (!isAuthenticated()) throw new Error(SIN_SESION);
  // Solo se envía lo que la pantalla permite editar: no pisa lo que no carga.
  const { rutEmisor: _emisor, glosa: _glosa, documentoReferenciaId: _referencia, ...cambios } = cuerpoDocumento(doc, rutEmisor);
  await apiFetch(`/api/documentosTributarios/${doc.id}`, { method: 'PUT', body: JSON.stringify(cambios) });
}

export async function contabilizarDocumento(id: string, opciones: { cuentaGastoId?: string; cuentaIngresoId?: string }): Promise<{ documento: DocumentoTributario; asiento: AsientoContable }> {
  return apiFetch<{ documento: DocumentoTributario; asiento: AsientoContable }>(`/api/documentosTributarios/${id}/contabilizar`, {
    method: 'POST',
    body: JSON.stringify(opciones),
  });
}

export async function deleteDocumento(id: string): Promise<void> {
  await apiFetch(`/api/documentosTributarios/${id}`, { method: 'DELETE' });
}

// ============ HONORARIOS ============

export async function fetchHonorarios(): Promise<Honorario[]> {
  const empresaId = getEmpresaActivaId();
  const params = empresaId ? { empresaId } : {};
  const rows = await fetchAll<Record<string, unknown>>('/api/honorarios', params);
  return rows.map(r => ({
    id: r.id as string,
    rut: r.rut as string,
    nombre: r.nombre as string,
    folio: r.folio ? r.folio as number : undefined,
    direccion: (r.direccion as string) || '',
    periodo: r.periodo as string,
    montoBruto: r.montoBruto as number,
    retencion: r.retencion as number,
    montoLiquido: r.montoLiquido as number,
    fechaPago: r.fechaPago ? (r.fechaPago as string).substring(0, 10) : '',
    estado: (r.estado as Honorario['estado']) || 'pendiente',
    asientoId: (r.asientoId as string) || undefined,
  }));
}

export async function saveHonorario(h: Honorario): Promise<{ id: string }> {
  if (!isAuthenticated()) throw new Error(SIN_SESION);
  const guardado = await apiFetch<{ id?: string }>('/api/honorarios', {
    method: 'POST',
    body: JSON.stringify({
      id: h.id,
      empresaId: getEmpresaActivaId(),
      rut: h.rut,
      nombre: h.nombre,
      direccion: h.direccion || null,
      periodo: h.periodo,
      montoBruto: h.montoBruto,
      retencion: h.retencion,
      montoLiquido: h.montoLiquido,
      fechaPago: h.fechaPago || null,
      estado: h.estado || 'pendiente',
    }),
  });
  return { id: guardado?.id || h.id };
}

export async function updateHonorario(h: Honorario): Promise<void> {
  await apiFetch(`/api/honorarios/${h.id}`, {
    method: 'PUT',
    body: JSON.stringify({
      rut: h.rut,
      nombre: h.nombre,
      direccion: h.direccion || null,
      periodo: h.periodo,
      montoBruto: h.montoBruto,
      retencion: h.retencion,
      montoLiquido: h.montoLiquido,
      fechaPago: h.fechaPago || null,
      estado: h.estado || 'pendiente',
    }),
  });
}

export async function deleteHonorario(id: string): Promise<void> {
  await apiFetch(`/api/honorarios/${id}`, { method: 'DELETE' });
}
