/**
 * Régimen tributario de cada empresa: tasa de Primera Categoría y PPM.
 * Fuentes: SII, Circular 34 de 2023 y Circular 53 de 2025 (Pro Pyme).
 * Solo se cargan años confirmados; para los demás se devuelve null y la
 * pantalla lo dice, en vez de suponer una tasa.
 */
export type Regimen = 'general' | 'propyme' | 'transparente';

export const REGIMENES: { value: Regimen; label: string }[] = [
  { value: 'propyme', label: 'Pro Pyme General (14 D N°3)' },
  { value: 'general', label: 'General semi integrado (14 A)' },
  { value: 'transparente', label: 'Pro Pyme Transparente (14 D N°8)' },
];

const PRIMERA_CATEGORIA: Record<Regimen, Record<number, number>> = {
  // 2028 queda en 15% por la rebaja transitoria.
  propyme: { 2023: 0.1, 2024: 0.125, 2025: 0.125, 2026: 0.125, 2027: 0.125, 2028: 0.15 },
  general: { 2023: 0.27, 2024: 0.27, 2025: 0.27, 2026: 0.27 },
  transparente: {},
};

/** `anioComercial` es el año en que se obtuvo la renta (el AT es el siguiente). */
export function tasaPrimeraCategoria(regimen: Regimen, anioComercial: number): number | null {
  // La empresa transparente no paga Primera Categoría: tributan sus dueños.
  if (regimen === 'transparente') return 0;
  return PRIMERA_CATEGORIA[regimen][anioComercial] ?? null;
}

/**
 * Tasas de PPM del régimen Pro Pyme General para un mes de ingresos, en
 * porcentaje. `menor`: primer año o ingresos del año anterior hasta 50.000 UF.
 */
export function ppmProPyme(periodo: string): { menor: number; mayor: number } | null {
  const rebajada = (periodo >= '2023-06' && periodo <= '2024-12') || (periodo >= '2025-08' && periodo <= '2027-12');
  if (rebajada) return { menor: 0.125, mayor: 0.25 };
  if (periodo >= '2025-01' && periodo <= '2025-07') return { menor: 0.25, mayor: 0.5 };
  return null;
}

export const porcentaje = (tasa: number) => `${(tasa * 100).toLocaleString('es-CL', { maximumFractionDigits: 2 })}%`;
