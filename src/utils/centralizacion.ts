// Documentos de un periodo que todavia no tienen comprobante.
import { DocumentoTributario } from '../types';
import { anioMesDe } from './periodo';

export type TipoLibro = 'ventas' | 'compras' | 'boletas';

export function libroDe(d: DocumentoTributario): TipoLibro | null {
  const tipo = String(d.tipo);
  if (tipo === 'guia_despacho') return null; // no se contabiliza
  if (d.libro === 'compras' || tipo === 'factura_compra') return 'compras';
  return tipo.startsWith('boleta') ? 'boletas' : 'ventas';
}

export function documentosDelPeriodo(documentos: DocumentoTributario[], libro: TipoLibro, anio: number, mes: number) {
  const vigentes = documentos.filter((d) => {
    const periodo = anioMesDe(d.fecha); // por texto: new Date() corre lo fechado el dia 1 al mes anterior
    return d.estado !== 'anulado' && periodo?.anio === anio && periodo?.mes === mes && libroDe(d) === libro;
  });
  const porContabilizar = vigentes.filter((d) => !d.asientoId);
  return { porContabilizar, yaContabilizados: vigentes.length - porContabilizar.length };
}
