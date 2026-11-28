// Indicadores previsionales de Previred: campos que se ingresan, conversion
// entre formulario y lo que guarda el servidor, y comparacion al importar un PDF.

export interface Indicadores {
  periodo: string;
  valorUf: number;
  valorUtm: number;
  sueldoMinimo: number;
  topeAfpSaludUf: number;
  topeCesantiaUf: number;
  tasaSis: number; // fraccion: 0.0178 = 1,78%
  valorTramoA: number;
  valorTramoB: number;
  valorTramoC: number;
  detalle?: Record<string, any>;
  actualizadoEn?: string;
  actualizadoPor?: string;
}

export interface BoletinLeido extends Indicadores {
  avisos: string[];
  actual: Indicadores | null;
}

export interface Campo {
  ruta: string;
  etiqueta: string;
  /** Imprescindible para calcular liquidaciones. */
  esencial?: boolean;
  /** Se guarda como fraccion y se muestra en porcentaje. */
  fraccion?: boolean;
}

export const AFPS: Array<{ clave: string; nombre: string }> = [
  { clave: 'capital', nombre: 'Capital' },
  { clave: 'cuprum', nombre: 'Cuprum' },
  { clave: 'habitat', nombre: 'Habitat' },
  { clave: 'planvital', nombre: 'PlanVital' },
  { clave: 'provida', nombre: 'Provida' },
  { clave: 'modelo', nombre: 'Modelo' },
  { clave: 'uno', nombre: 'Uno' },
];

export const GRUPOS: Array<{ titulo: string; nota?: string; campos: Campo[] }> = [
  { titulo: 'UF, UTM y UTA', campos: [
    { ruta: 'valorUf', etiqueta: 'UF último día del mes', esencial: true },
    { ruta: 'detalle.ufAnterior', etiqueta: 'UF mes anterior' },
    { ruta: 'valorUtm', etiqueta: 'UTM', esencial: true },
    { ruta: 'detalle.valorUta', etiqueta: 'UTA' },
  ] },
  { titulo: 'Rentas topes imponibles', campos: [
    { ruta: 'topeAfpSaludUf', etiqueta: 'Tope AFP y salud (UF)', esencial: true },
    { ruta: 'detalle.topes.afpSaludPesos', etiqueta: 'Tope AFP y salud ($)' },
    { ruta: 'detalle.topes.inpUf', etiqueta: 'Tope INP (UF)' },
    { ruta: 'detalle.topes.inpPesos', etiqueta: 'Tope INP ($)' },
    { ruta: 'topeCesantiaUf', etiqueta: 'Tope seguro de cesantía (UF)', esencial: true },
    { ruta: 'detalle.topes.cesantiaPesos', etiqueta: 'Tope seguro de cesantía ($)' },
  ] },
  { titulo: 'Rentas mínimas imponibles', campos: [
    { ruta: 'sueldoMinimo', etiqueta: 'Sueldo mínimo (dependientes)', esencial: true },
    { ruta: 'detalle.rentasMinimas.menoresMayores', etiqueta: 'Menores de 18 y mayores de 65' },
    { ruta: 'detalle.rentasMinimas.casaParticular', etiqueta: 'Trabajadores de casa particular' },
    { ruta: 'detalle.rentasMinimas.noRemuneracional', etiqueta: 'Fines no remuneracionales' },
  ] },
  { titulo: 'Seguro Social y SIS (%)', campos: [
    { ruta: 'tasaSis', etiqueta: 'SIS (%)', esencial: true, fraccion: true },
    { ruta: 'detalle.seguroSocial.expectativaVida', etiqueta: 'Expectativa de vida (%)' },
    { ruta: 'detalle.seguroSocial.rentabilidadProtegida', etiqueta: 'Rentabilidad protegida (%)' },
  ] },
  { titulo: 'Seguro de cesantía AFC (%)', campos: [
    { ruta: 'detalle.afc.indefinido.empleador', etiqueta: 'Indefinido: empleador' },
    { ruta: 'detalle.afc.indefinido.trabajador', etiqueta: 'Indefinido: trabajador' },
    { ruta: 'detalle.afc.plazoFijo.empleador', etiqueta: 'Plazo fijo: empleador' },
    { ruta: 'detalle.afc.indefinido11.empleador', etiqueta: 'Indefinido 11 años o más: empleador' },
    { ruta: 'detalle.afc.casaParticular.empleador', etiqueta: 'Casa particular: empleador' },
  ] },
  { titulo: 'Distribución del 7% de salud, empleadores con CCAF (%)', campos: [
    { ruta: 'detalle.salud.ccaf', etiqueta: 'CCAF' },
    { ruta: 'detalle.salud.fonasa', etiqueta: 'Fonasa' },
  ] },
  { titulo: 'Asignación familiar', campos: [
    { ruta: 'valorTramoA', etiqueta: 'Tramo A: monto', esencial: true },
    { ruta: 'detalle.asignacionFamiliar.rentaMaxA', etiqueta: 'Tramo A: renta hasta' },
    { ruta: 'valorTramoB', etiqueta: 'Tramo B: monto', esencial: true },
    { ruta: 'detalle.asignacionFamiliar.rentaMaxB', etiqueta: 'Tramo B: renta hasta' },
    { ruta: 'valorTramoC', etiqueta: 'Tramo C: monto', esencial: true },
    { ruta: 'detalle.asignacionFamiliar.rentaMaxC', etiqueta: 'Tramo C: renta hasta' },
    { ruta: 'detalle.asignacionFamiliar.rentaDesdeD', etiqueta: 'Tramo D: renta sobre' },
  ] },
  { titulo: 'Trabajos pesados (%)', campos: [
    { ruta: 'detalle.trabajoPesado.pesado.total', etiqueta: 'Pesado: total' },
    { ruta: 'detalle.trabajoPesado.pesado.empleador', etiqueta: 'Pesado: empleador' },
    { ruta: 'detalle.trabajoPesado.pesado.trabajador', etiqueta: 'Pesado: trabajador' },
    { ruta: 'detalle.trabajoPesado.menosPesado.total', etiqueta: 'Menos pesado: total' },
    { ruta: 'detalle.trabajoPesado.menosPesado.empleador', etiqueta: 'Menos pesado: empleador' },
    { ruta: 'detalle.trabajoPesado.menosPesado.trabajador', etiqueta: 'Menos pesado: trabajador' },
  ] },
  { titulo: 'APV y depósito convenido ($)', campos: [
    { ruta: 'detalle.apv.topeMensualPesos', etiqueta: 'APV: tope mensual' },
    { ruta: 'detalle.apv.topeAnualPesos', etiqueta: 'APV: tope anual' },
    { ruta: 'detalle.apv.depositoConvenidoPesos', etiqueta: 'Depósito convenido: tope anual' },
  ] },
];

export const CAMPOS_AFP: Campo[] = AFPS.flatMap(a => [
  { ruta: `detalle.afp.${a.clave}.trabajador`, etiqueta: `${a.nombre}: trabajador` },
  { ruta: `detalle.afp.${a.clave}.empleador`, etiqueta: `${a.nombre}: empleador` },
  { ruta: `detalle.afp.${a.clave}.total`, etiqueta: `${a.nombre}: total` },
]);

const TODOS: Campo[] = [...GRUPOS.flatMap(g => g.campos), ...CAMPOS_AFP];

export function obtener(objeto: unknown, ruta: string): number | undefined {
  const valor = ruta.split('.').reduce<any>((o, k) => (o == null ? undefined : o[k]), objeto);
  return typeof valor === 'number' && Number.isFinite(valor) ? valor : undefined;
}

function asignar(objeto: Record<string, any>, ruta: string, valor: number) {
  const claves = ruta.split('.');
  let nodo = objeto;
  for (const k of claves.slice(0, -1)) nodo = (nodo[k] ??= {});
  nodo[claves[claves.length - 1]] = valor;
}

const limpiar = (n: number) => Math.round(n * 1e8) / 1e8;

/** Indicadores guardados -> textos del formulario. */
export function aFormulario(indice: Indicadores | null): Record<string, string> {
  const valores: Record<string, string> = {};
  if (!indice) return valores;
  for (const campo of TODOS) {
    const n = obtener(indice, campo.ruta);
    if (n !== undefined) valores[campo.ruta] = String(limpiar(campo.fraccion ? n * 100 : n));
  }
  return valores;
}

/** Formulario -> lo que se envia al servidor. Los campos vacios no se envian. */
export function desdeFormulario(periodo: string, valores: Record<string, string>): { indice?: Indicadores; faltan: string[] } {
  const salida: Record<string, any> = { periodo, detalle: {} };
  const faltan: string[] = [];
  for (const campo of TODOS) {
    const texto = (valores[campo.ruta] ?? '').trim().replace(',', '.');
    const n = texto === '' ? NaN : Number(texto);
    if (!Number.isFinite(n) || n < 0) {
      if (campo.esencial) faltan.push(campo.etiqueta);
      continue;
    }
    asignar(salida, campo.ruta, campo.fraccion ? limpiar(n / 100) : n);
  }
  if (!/^\d{4}-\d{2}$/.test(periodo)) faltan.unshift('Mes');
  if (faltan.length) return { faltan };
  salida.detalle.rentasMinimas = { ...salida.detalle.rentasMinimas, dependientes: salida.sueldoMinimo };
  return { indice: salida as Indicadores, faltan };
}

/** El mes ya cargado tiene un sueldo minimo mayor: el boletin es anterior a una correccion retroactiva. */
export const esBoletinSinCorreccion = (leido: BoletinLeido) => !!leido.actual && leido.sueldoMinimo < leido.actual.sueldoMinimo;

/** Toma el boletin pero conserva el sueldo minimo y la asignacion familiar ya corregidos. */
export function conservarCorregidos(leido: BoletinLeido): Indicadores {
  const actual = leido.actual!;
  const detalle: Record<string, any> = { ...leido.detalle };
  // Los demas minimos y tramos del PDF son los antiguos: se usan los guardados o se omiten.
  detalle.rentasMinimas = actual.detalle?.rentasMinimas ?? { dependientes: actual.sueldoMinimo };
  if (actual.detalle?.asignacionFamiliar) detalle.asignacionFamiliar = actual.detalle.asignacionFamiliar;
  else delete detalle.asignacionFamiliar;
  return {
    ...soloIndicadores(leido),
    sueldoMinimo: actual.sueldoMinimo,
    valorTramoA: actual.valorTramoA,
    valorTramoB: actual.valorTramoB,
    valorTramoC: actual.valorTramoC,
    detalle,
  };
}

/** Quita lo que el lector agrega para la vista previa (avisos y valores actuales). */
export function soloIndicadores(leido: BoletinLeido): Indicadores {
  const { avisos: _avisos, actual: _actual, ...indice } = leido;
  return indice;
}

/** Cambios en los datos principales respecto de lo ya cargado. */
export function diferencias(nuevo: Indicadores, actual: Indicadores | null): Array<{ etiqueta: string; antes: number; despues: number }> {
  if (!actual) return [];
  return TODOS.filter(c => c.esencial).flatMap(campo => {
    const antes = obtener(actual, campo.ruta);
    const despues = obtener(nuevo, campo.ruta);
    if (antes === undefined || despues === undefined || Math.abs(antes - despues) < 1e-9) return [];
    const escala = campo.fraccion ? 100 : 1;
    return [{ etiqueta: campo.etiqueta, antes: limpiar(antes * escala), despues: limpiar(despues * escala) }];
  });
}
