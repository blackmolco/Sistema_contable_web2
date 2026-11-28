// Datos del formulario del mes y estado de los pasos de Remuneraciones.

export interface DatosMes {
  diasTrabajados: number;
  horasSemanales: number;
  horasExtra: number;
  sueldoBase: number;
  colacion: number;
  movilizacion: number;
  bonos: number;
  aguinaldo: number;
  anticipos: number;
  prestamos: number;
}

export interface LiquidacionGuardada {
  diasTrabajados: number;
  sueldoBase: number; // proporcional a los dias trabajados
  bonos?: number;
  horasExtras: number;
  montoHorasExtras: number;
  gratificacion: number;
  totalImponible: number;
  colacion: number;
  movilizacion: number;
  anticipos: number;
  prestamos: number;
  datosIngreso?: Partial<DatosMes> | null;
}

type Ficha = { sueldoBase: number; colacion: number; movilizacion: number };

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** "2026-11" -> "noviembre 2026" */
export function nombreMes(periodo: string) {
  const [anio, mes] = periodo.split('-');
  const nombre = MESES[Number(mes) - 1];
  return nombre ? `${nombre} ${anio}` : periodo;
}

/** Jornada semanal legal (Ley 21.561). Mismos tramos que el motor del servidor. */
export function jornadaLegal(periodo: string) {
  if (periodo >= '2028-04') return 40;
  if (periodo >= '2026-04') return 42;
  if (periodo >= '2024-04') return 44;
  return 45;
}

/** Haberes imponibles que no estan en sueldo, horas extra, bonos ni gratificacion. */
export function otrosImponibles(l: LiquidacionGuardada, aguinaldo = 0) {
  const resto = l.totalImponible - l.sueldoBase - l.montoHorasExtras - (l.bonos || 0) - l.gratificacion - aguinaldo;
  return resto > 2 ? Math.round(resto) : 0; // 2 = margen de redondeo
}

/**
 * Lo que debe mostrar el formulario: lo escrito al calcular y, en
 * liquidaciones anteriores a que se guardara, lo que se deduce de sus montos.
 * Sin liquidacion, los valores de la ficha para un mes completo.
 */
export function datosDelMes(ficha: Ficha, liq: LiquidacionGuardada | undefined, periodo: string): DatosMes {
  const porDefecto: DatosMes = {
    diasTrabajados: 30, horasSemanales: jornadaLegal(periodo), horasExtra: 0,
    sueldoBase: ficha.sueldoBase, colacion: ficha.colacion || 0, movilizacion: ficha.movilizacion || 0,
    bonos: 0, aguinaldo: 0, anticipos: 0, prestamos: 0,
  };
  if (!liq) return porDefecto;

  const dias = liq.diasTrabajados;
  let base = dias === 30 ? liq.sueldoBase : dias > 0 ? Math.round((liq.sueldoBase * 30) / dias) : ficha.sueldoBase;
  if (Math.abs(base - ficha.sueldoBase) <= 2) base = ficha.sueldoBase;

  let horasSemanales = porDefecto.horasSemanales;
  if (liq.horasExtras > 0 && liq.montoHorasExtras > 0) {
    const deducidas = Math.round((base * 28 * 1.5 * liq.horasExtras) / (30 * 4 * liq.montoHorasExtras));
    if (deducidas >= 1 && deducidas <= 45) horasSemanales = deducidas;
  }

  const deducidos: DatosMes = {
    diasTrabajados: dias, horasSemanales, horasExtra: liq.horasExtras, sueldoBase: base,
    colacion: liq.colacion, movilizacion: liq.movilizacion, bonos: liq.bonos || 0,
    aguinaldo: otrosImponibles(liq), anticipos: liq.anticipos, prestamos: liq.prestamos,
  };
  return { ...deducidos, ...(liq.datosIngreso || {}) };
}

export const mismosDatos = (a: DatosMes, b: DatosMes) =>
  (Object.keys(a) as (keyof DatosMes)[]).every((k) => a[k] === b[k]);

/** Mensaje si falta o sobra algo antes de calcular; null si esta bien. */
export function errorEnDatos(d: DatosMes): string | null {
  if (!(d.sueldoBase > 0)) return 'Ingresa el sueldo base.';
  if (!Number.isInteger(d.diasTrabajados) || d.diasTrabajados < 0 || d.diasTrabajados > 31) return 'Los días trabajados deben ser un número entre 0 y 31.';
  if (!(d.horasSemanales >= 1 && d.horasSemanales <= 45)) return 'La jornada semanal debe estar entre 1 y 45 horas.';
  if (!(d.horasExtra >= 0)) return 'Las horas extra no pueden ser negativas.';
  return null;
}

export const PASOS = ['Mes', 'Datos', 'Revisar', 'Contabilizar', 'Pagar'] as const;

/** Indice del paso actual; PASOS.length cuando todo esta pagado. */
export function pasoActual(e: {
  hayIndicadores: boolean; activos: number; calculados: number; pendientes: number;
  centralizadas: number; viendoComprobante: boolean; porPagar: number | null;
}) {
  if (!e.hayIndicadores && e.centralizadas === 0) return 0;
  if (e.viendoComprobante) return 3;
  if (e.calculados < e.activos) return 1;
  if (e.pendientes > 0) return 2;
  if (e.centralizadas > 0) return e.porPagar !== null && e.porPagar < 1 ? PASOS.length : 4;
  return 1;
}
