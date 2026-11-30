/**
 * Impuesto Único de Segunda Categoría, tabla mensual en UTM.
 * Fuente: SII, tablas mensuales 2026. El servidor usa los mismos tramos
 * (backend/services/motorRemuneraciones.js): si cambian, cambiar ambos.
 */
export const TRAMOS_IMPUESTO_UNICO = [
  { hasta: 13.5, factor: 0, rebaja: 0 },
  { hasta: 30, factor: 0.04, rebaja: 0.54 },
  { hasta: 50, factor: 0.08, rebaja: 1.74 },
  { hasta: 70, factor: 0.135, rebaja: 4.49 },
  { hasta: 90, factor: 0.23, rebaja: 11.14 },
  { hasta: 120, factor: 0.304, rebaja: 17.8 },
  { hasta: 310, factor: 0.35, rebaja: 23.32 },
  { hasta: Infinity, factor: 0.4, rebaja: 38.82 },
];

export const URL_TABLA_SII = 'https://www.sii.cl/valores_y_fechas/impuesto_2da_categoria/impuesto2026.htm';

/** La tabla del mes en pesos, según la UTM de ese mes. */
export function tablaEnPesos(utm: number) {
  return TRAMOS_IMPUESTO_UNICO.map((t, i) => ({
    tramo: i + 1,
    desde: (TRAMOS_IMPUESTO_UNICO[i - 1]?.hasta ?? 0) * utm,
    hasta: t.hasta === Infinity ? Infinity : t.hasta * utm,
    factor: t.factor,
    rebaja: t.rebaja * utm,
  }));
}

/** `base` es la renta imponible del mes ya descontadas las cotizaciones. */
export function impuestoUnico(base: number, utm: number) {
  const tabla = tablaEnPesos(utm);
  const fila = tabla.find((t) => base <= t.hasta) ?? tabla[tabla.length - 1];
  return { ...fila, impuesto: Math.max(0, Math.round(base * fila.factor - fila.rebaja)) };
}
