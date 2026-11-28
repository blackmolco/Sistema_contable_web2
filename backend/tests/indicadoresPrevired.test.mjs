// Lector del boletin de Indicadores Previsionales de Previred y su uso en el
// motor de remuneraciones. Las filas de abajo son las de los boletines publicos
// de noviembre 2026 (diseño nuevo) y mayo 2026 (diseño anterior).
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const { parsearIndicadores, filasDesdeItems } = require('../services/indicadoresPrevired');
const { calcularLiquidacion } = require('../services/motorRemuneraciones');

const NOVIEMBRE = `Indicadores Previsionales PREVIRED
Para Cotizaciones a Pagar en Diciembre 2026 (Remuneraciones Noviembre 2026)
IMPORTANTE:
Nueva Tasa
Seguro de Invalidez y Sobrevivencia (SIS): 1,79%
Expectativa de Vida: 0,71%
Valor UF | Valor | UTM | UTA
Al 30 de Noviembre del 2026: | $ 41.439,89 | Noviembre 2026 | $ 72.440 | $ 869.280
Al 31 de Octubre del 2026: | $ 41.247,63
Rentas Topes Imponibles | Rentas Mínimas Imponibles
Para afiliados a una AFP (90 UF): | $ 3.729.590 | Trab. Dependientes e Independientes: | $553.553
Para afiliados al INP (60 UF): | $ 2.474.858 | Menores de 18 y Mayores de 65: | $412.938
Para Seguro de Cesantía(135,2 UF): | $ 5.602.673 | Trabajadores de Casa Particular: | $553.553
Para fines no remuneracionales: | $356.815
Cargo del Trabajador (*) | Cargo del Empleador Total a Pagar(**) | Rentabilidad Protegida | 0,90%
Capital | 11,44% | 0,1% | 11,54% | Expectativa de Vida | 0,71%
Cuprum | 11,44% | 0,1% | 11,54% | Seguro de Invalidez y Sobrevivencia (SIS) (*) | 1,79%
Habitat | 11,27% | 0,1% | 11,37%
PlanVital | 11,16% | 0,1% | 11,26%
Provida | 11,45% | 0,1% | 11,55% | y trabajadores dependientes.
Modelo | 10,58% | 0,1% | 10,68%
Uno | 10,46% | 0,1% | 10,56% | Distribución del 7% Salud, para empleadores
optan no cotizar al Seguro Social. | CCAF | 4,2% R.I.
FONASA | 2,8% R.I.
Plazo Indefinido | 2,4% R.I. | 0,6% R.I.
Plazo Fijo | 3,0% R.I. | - | Cotización para Trabajos Pesados
Plazo Indefinido 11 años o más (*) 0,8% R.I. | - | Calificación | Financiamiento
Trabajador de Casa Particular(**) | 3,0% R.I. | - | Puesto de Trabajo | Empleador | Trabajador
Trabajo Pesado 4% | 2% R.I. | 2% R.I.
(*) Para mayor información, visita www.afc.cl. | Trabajo Menos Pesado 2% | 1% R.I. | 1% R.I.
Tope Mensual (50 UF): | $ 2.071.995 | Tramo | Monto | Requisito de Renta
Tope Anual (600 UF): | $ 24.863.934 | 1 (A) | $ 22.601 | Renta < ó = $ 649.039
2 (B) | $ 13.870 | Renta > $ 649.039 < = $ 947.990
Depósito Convenido | 3 (C) | $ 4.382 | Renta > $ 947.990 < = $ 1.478.539
Tope Anual (900 UF): | $ 37.295.901 | 4 (D) | - | Renta > $ 1.478.539`;

// Diseño anterior a agosto 2026, con las letras separadas que traen algunos PDF.
const MAYO = NOVIEMBRE
  .replace('(Remuneraciones Noviembre 2026)', '(Remuneraciones Mayo 2026)')
  .replace(/IMPORTANTE:[\s\S]*?Expectativa de Vida: 0,71%\n/, '')
  .replace('| Rentabilidad Protegida | 0,90%', '| Expectativa de Vida | 0,9%')
  .replace('| Expectativa de Vida | 0,71%\nCuprum', '| Seguro de Invalidez y Sobrevivencia (SIS)\nCuprum')
  .replace('| Seguro de Invalidez y Sobrevivencia (SIS) (*) | 1,79%', '| Tasa SIS | 1,62%')
  .replace('Menores de 18 y Mayores de 65', 'Menores de 18 y Mayore s de 65')
  .replace('3 (C) | $ 4.382', '3 (C ) $ 4.382')
  .replace('(**) | 3,0% R.I.', '(* *) | 3,0% R.I.');

describe('parsearIndicadores', () => {
  it('lee todos los indicadores del boletin de noviembre', () => {
    const r = parsearIndicadores(NOVIEMBRE);
    expect(r).toMatchObject({
      periodo: '2026-11', valorUf: 41439.89, valorUtm: 72440, sueldoMinimo: 553553, tasaSis: 0.0179,
      topeAfpSaludUf: 90, topeCesantiaUf: 135.2, valorTramoA: 22601, valorTramoB: 13870, valorTramoC: 4382,
    });
    expect(r.detalle.valorUta).toBe(869280);
    expect(r.detalle.ufAnterior).toBe(41247.63);
    expect(Object.keys(r.detalle.afp)).toHaveLength(7);
    expect(r.detalle.afp.habitat).toEqual({ trabajador: 11.27, empleador: 0.1, total: 11.37 });
    expect(r.detalle.seguroSocial).toEqual({ rentabilidadProtegida: 0.9, expectativaVida: 0.71 });
    expect(r.detalle.salud).toEqual({ ccaf: 4.2, fonasa: 2.8 });
    expect(r.detalle.afc.indefinido).toEqual({ empleador: 2.4, trabajador: 0.6 });
    expect(r.detalle.afc.indefinido11).toEqual({ empleador: 0.8, trabajador: 0 });
    expect(r.detalle.trabajoPesado.menosPesado).toEqual({ total: 2, empleador: 1, trabajador: 1 });
    expect(r.detalle.rentasMinimas.noRemuneracional).toBe(356815);
    expect(r.detalle.apv.depositoConvenidoPesos).toBe(37295901);
    expect(r.detalle.asignacionFamiliar).toEqual({ rentaMaxA: 649039, rentaMaxB: 947990, rentaMaxC: 1478539, rentaDesdeD: 1478539 });
    expect(r.avisos).toEqual([]);
  });

  it('lee el diseño anterior y tolera letras separadas', () => {
    const r = parsearIndicadores(MAYO);
    expect(r.periodo).toBe('2026-05');
    expect(r.tasaSis).toBe(0.0162);
    expect(r.detalle.seguroSocial).toEqual({ rentabilidadProtegida: 0, expectativaVida: 0.9 });
    expect(r.detalle.rentasMinimas.menoresMayores).toBe(412938);
    expect(r.valorTramoC).toBe(4382);
    expect(r.detalle.afc.casaParticular).toEqual({ empleador: 3, trabajador: 0 });
  });

  it('rechaza un PDF que no es el boletin o al que le faltan datos', () => {
    expect(() => parsearIndicadores('Factura electronica')).toThrow(/no es un boletín/i);
    expect(() => parsearIndicadores(NOVIEMBRE.replace(/^Habitat.*$/m, ''))).toThrow(/Tabla de AFP/);
  });

  it('un valor fuera de rango se rechaza', () => {
    expect(() => parsearIndicadores(NOVIEMBRE.replace('$ 41.439,89', '$ 414,39'))).toThrow(/fuera de rango/);
  });

  it('reconstruye las filas visuales a partir de la posicion del texto', () => {
    const item = (str, x, y, ancho) => ({ str, x, y, ancho });
    expect(filasDesdeItems([
      item('11,44%', 120, 100, 30), item('Capital', 20, 101, 35), item('Hab', 20, 80, 18), item('itat', 38.2, 80, 20),
    ])).toBe('Capital | 11,44%\nHabitat');
  });
});

describe('El motor usa los indicadores del mes', () => {
  // El motor redondea desde la base sin redondear: se admite $1 de diferencia.
  const cerca = (valor, esperado) => expect(Math.abs(valor - esperado)).toBeLessThanOrEqual(1);
  const leido = parsearIndicadores(NOVIEMBRE);
  const indices = { ...leido };
  const sinDetalle = { ...leido, detalle: {} };
  const trabajador = (extra = {}) => ({
    tipoContrato: 'indefinido', sueldoBase: 1_000_000, colacion: 0, movilizacion: 0, afp: 'AFP Hábitat', tasaAfp: 0.10,
    isapre: null, saludPactado: 0, tramoAsignacionFamiliar: 'D', cargasSimples: 0, cargasMaternales: 0, cargasInvalidez: 0,
    tipoTrabajadorPrevired: '0', ...extra,
  });
  const liquidar = (t, idx) => calcularLiquidacion(t, {}, idx, '2026-11');

  it('descuenta la tasa oficial de la AFP del mes, no la de la ficha', () => {
    const r = liquidar(trabajador(), indices);
    cerca(r.descuentoAFP, r.totalImponible * 0.1127);
    const sin = liquidar(trabajador(), sinDetalle);
    cerca(sin.descuentoAFP, sin.totalImponible * 0.10);
  });

  it('Seguro Social del empleador segun el boletin (0,90% + 0,71%) mas 0,1% a la cuenta individual', () => {
    const r = liquidar(trabajador(), indices);
    cerca(r.aporteReformaPrevisional, r.totalImponible * (0.001 + 0.009 + 0.0071));
  });

  it('usa las tasas de cesantia del boletin', () => {
    const cambiado = { ...indices, detalle: { ...indices.detalle, afc: { indefinido: { empleador: 3, trabajador: 1 }, plazoFijo: { empleador: 4, trabajador: 0 } } } };
    const r = liquidar(trabajador(), cambiado);
    cerca(r.descuentoAFC, r.totalImponible * 0.01);
    cerca(r.aporteAfcEmpresa, r.totalImponible * 0.03);
    const fijo = liquidar(trabajador({ tipoContrato: 'plazo_fijo' }), cambiado);
    cerca(fijo.aporteAfcEmpresa, fijo.totalImponible * 0.04);
  });

  it('un pensionado que no cotiza no se ve afectado', () => {
    const t = trabajador({ tipoTrabajadorPrevired: '2', afp: 'Sin Afiliación AFP', tasaAfp: 0, sueldoBase: 553_553 });
    const r = liquidar(t, indices);
    expect(r.descuentoAFP + r.aporteSis + r.aporteReformaPrevisional + r.aporteAfcEmpresa + r.descuentoAFC).toBe(0);
    expect(r.descuentoSalud).toBe(48_436);
  });
});
