// Datos del panel de inicio calculados a partir de la fecha y de la contabilidad.
import { AsientoContable, Cuenta } from '../types';
import { formatCurrency } from './calculos';
import { nombreMes } from './remuneraciones';
import { diasHasta, fechaF29, fechaPrevired } from './vencimientos';

export interface Vencimiento {
  nombre: string;
  fecha: string; // "13 dic 2026"
  dias: number;
  tipo: 'previsional' | 'impuesto';
}

const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** Próximos plazos mensuales de cotizaciones y F29 (ver utils/vencimientos). */
export function proximosVencimientos(hoy: Date, cantidad = 4): Vencimiento[] {
  const lista: (Vencimiento & { orden: number })[] = [];
  for (let i = 0; i <= cantidad; i++) {
    const anio = hoy.getFullYear();
    const mes = hoy.getMonth() + i;
    const anterior = new Date(anio, mes - 1, 1);
    const periodo = nombreMes(`${anterior.getFullYear()}-${String(anterior.getMonth() + 1).padStart(2, '0')}`).split(' ')[0];
    const agregar = (fecha: Date, nombre: string, tipo: Vencimiento['tipo']) => {
      const dias = diasHasta(fecha, hoy);
      if (dias < 0) return;
      lista.push({ nombre, tipo, dias, orden: fecha.getTime(), fecha: `${fecha.getDate()} ${MESES_CORTOS[fecha.getMonth()]} ${fecha.getFullYear()}` });
    };
    agregar(fechaPrevired(anio, mes), `Cotizaciones Previred de ${periodo}`, 'previsional');
    agregar(fechaF29(anio, mes), `F29 de ${periodo}`, 'impuesto');
  }
  return lista.sort((a, b) => a.orden - b.orden).slice(0, cantidad).map(({ orden: _orden, ...v }) => v);
}

export interface Pendiente {
  id: string;
  titulo: string;
  detalle: string;
  destino: string;
  accion: string;
}

/**
 * Lo que de verdad falta por hacer. `indicadoresCargados` y
 * `liquidacionesSinContabilizar` son null cuando no se pueden consultar.
 */
export function pendientesEmpresa({ asientos, cuentas, periodo, indicadoresCargados, liquidacionesSinContabilizar }: {
  asientos: AsientoContable[];
  cuentas: Cuenta[];
  periodo: string; // AAAA-MM actual
  indicadoresCargados: boolean | null;
  liquidacionesSinContabilizar: number | null;
}): Pendiente[] {
  const lista: Pendiente[] = [];
  const porAprobar = asientos.filter((a) => a.estado === 'pendiente');
  if (porAprobar.length > 0) {
    const meses = porAprobar.map((a) => String(a.fecha).slice(0, 7)).sort();
    const desde = nombreMes(meses[0]);
    const hasta = nombreMes(meses[meses.length - 1]);
    lista.push({
      id: 'comprobantes', titulo: `${porAprobar.length} comprobante(s) pendiente(s)`,
      detalle: `De ${desde === hasta ? desde : `${desde} a ${hasta}`}. No entran en los libros ni informes hasta contabilizarlos.`,
      destino: '/asientos?estado=pendiente', accion: 'Ver comprobantes',
    });
  }
  if (indicadoresCargados === false) {
    lista.push({ id: 'indicadores', titulo: `Faltan los indicadores Previred de ${nombreMes(periodo)}`, detalle: 'Son necesarios para calcular las liquidaciones del mes.', destino: '/indicadores-previred', accion: 'Ver indicadores' });
  }
  if (liquidacionesSinContabilizar) {
    lista.push({ id: 'liquidaciones', titulo: `${liquidacionesSinContabilizar} liquidación(es) sin contabilizar`, detalle: 'Están calculadas, pero no figuran en la contabilidad.', destino: '/remuneraciones', accion: 'Ir a Remuneraciones' });
  }
  const sueldos = new Set(cuentas.filter((c) => c.tipoAuxiliar === 'trabajador' && c.naturaleza === 'acreedora').map((c) => c.id));
  const porPagar = asientos.filter((a) => a.estado !== 'anulado')
    .reduce((total, a) => total + a.detalles.reduce((s, d) => s + (sueldos.has(d.cuentaId) ? d.haber - d.debe : 0), 0), 0);
  if (porPagar >= 1) {
    lista.push({ id: 'sueldos', titulo: `Sueldos por pagar: ${formatCurrency(porPagar)}`, detalle: 'Saldo contabilizado sin pago registrado.', destino: '/cuenta-corriente', accion: 'Ver cuenta corriente' });
  }
  return lista;
}
