// Auxiliar "trabajador": las cuentas como Remuneraciones por Pagar y Anticipos
// de Sueldos llevan el RUT del trabajador. Los trabajadores no son entidades
// (clientes/proveedores), asi que el comprobante manual los toma de aqui.
import { AsientoContable, Cuenta } from '../types';

export type TrabajadorAuxiliar = { rut: string; nombre: string };

const normalizar = (rut: string) => rut.replace(/[^0-9kK]/g, '').toUpperCase();

const vigentes = (asientos: AsientoContable[]) => asientos.filter((a) => a.estado !== 'anulado');

/**
 * Saldo por "rut|documentoId", segun la naturaleza de la cuenta. Los
 * comprobantes anulados no cuentan. Con `cuentaId` solo mira esa cuenta.
 */
export function saldosPorDocumento(asientos: AsientoContable[], cuentas: Cuenta[], cuentaId?: string) {
  const naturaleza = new Map(cuentas.map((c) => [c.id, c.naturaleza]));
  const mapa = new Map<string, number>();
  vigentes(asientos).forEach((asiento) => {
    asiento.detalles.forEach((d) => {
      if (!d.rutAuxiliar || !d.documentoId) return;
      if (cuentaId && d.cuentaId !== cuentaId) return;
      const signo = (naturaleza.get(d.cuentaId) ?? 'deudora') === 'deudora' ? 1 : -1;
      const clave = `${d.rutAuxiliar}|${d.documentoId}`;
      mapa.set(clave, (mapa.get(clave) ?? 0) + (d.debe - d.haber) * signo);
    });
  });
  return mapa;
}

/**
 * Trabajadores elegibles en una linea: los que ya aparecen en cuentas de
 * trabajador mas los de la nomina (si el usuario tiene acceso a ella).
 */
export function trabajadoresAuxiliares(
  asientos: AsientoContable[], cuentas: Cuenta[], nomina: TrabajadorAuxiliar[] = [],
): TrabajadorAuxiliar[] {
  const deTrabajador = new Set(cuentas.filter((c) => c.tipoAuxiliar === 'trabajador').map((c) => c.id));
  const porRut = new Map<string, TrabajadorAuxiliar>();
  const agregar = (rut: string, nombre: string) => {
    const clave = normalizar(rut);
    if (clave && !porRut.has(clave)) porRut.set(clave, { rut, nombre: nombre.trim().replace(/\s+/g, ' ') });
  };
  // Primero los comprobantes: su RUT es el que calza con los saldos pendientes.
  vigentes(asientos).forEach((a) => a.detalles.forEach((d) => {
    if (d.rutAuxiliar && deTrabajador.has(d.cuentaId)) agregar(d.rutAuxiliar, d.nombreAuxiliar || d.rutAuxiliar);
  }));
  nomina.forEach((t) => agregar(t.rut, t.nombre));
  return Array.from(porRut.values()).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
}

/** Documento del mismo mes que la fecha del comprobante (AAAA-MM-DD). */
export function documentoDelMes<T extends { label: string }>(documentos: T[], fecha: string): T | undefined {
  const periodo = fecha.slice(0, 7);
  return periodo.length === 7 ? documentos.find((d) => d.label.endsWith(` ${periodo}`)) : undefined;
}

/** "Sueldo líquido 2026-05" para los documentos que crea la centralizacion. */
export function etiquetasDeSueldo(asientos: AsientoContable[]) {
  const mapa = new Map<string, string>();
  vigentes(asientos).forEach((a) => {
    const periodo = /Centralizaci[oó]n Remuneraciones (\d{4}-\d{2})/i.exec(a.glosa)?.[1];
    if (!periodo) return;
    a.detalles.forEach((d) => {
      if (d.documentoId?.endsWith('-pagar')) mapa.set(d.documentoId, `Sueldo líquido ${periodo}`);
      if (d.documentoId?.endsWith('-deudor')) mapa.set(d.documentoId, `Anticipos/Préstamos ${periodo}`);
    });
  });
  return mapa;
}
