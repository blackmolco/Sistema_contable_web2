/** Libros en Excel: montos como números y fechas como fechas, listos para sumar. */
import * as XLSX from 'xlsx';

export type Celda = string | number | null | { fecha: string };

export interface ColumnaExcel {
  titulo: string;
  ancho: number;
  /** Se muestra con separador de miles. */
  monto?: boolean;
}

export interface HojaExcel {
  nombre: string;
  /** Líneas sobre la tabla: empresa, título, período. */
  encabezado: string[];
  columnas: ColumnaExcel[];
  filas: Celda[][];
}

/** Número de serie de Excel para "AAAA-MM-DD", sin que la zona horaria corra el día. */
export function serieDeFecha(fecha: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(fecha ?? '');
  if (!m) return null;
  return (Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) - Date.UTC(1899, 11, 30)) / 86_400_000;
}

export function construirHoja({ encabezado, columnas, filas }: HojaExcel): XLSX.WorkSheet {
  const sobre: Celda[][] = [...encabezado.map((texto): Celda[] => [texto]), []];
  const datos = filas.map((fila) => fila.map((c) => (c && typeof c === 'object' ? serieDeFecha(c.fecha) ?? c.fecha : c)));
  const hoja = XLSX.utils.aoa_to_sheet([...sobre, columnas.map((c) => c.titulo), ...datos]);
  const primera = sobre.length + 1;
  filas.forEach((fila, i) => fila.forEach((celda, j) => {
    const destino = hoja[XLSX.utils.encode_cell({ r: primera + i, c: j })];
    if (!destino || destino.t !== 'n') return;
    if (celda && typeof celda === 'object') destino.z = 'dd-mm-yyyy';
    else if (columnas[j]?.monto) destino.z = '#,##0';
  }));
  hoja['!cols'] = columnas.map((c) => ({ wch: c.ancho }));
  return hoja;
}

// Excel no acepta estos signos ni más de 31 caracteres en el nombre de la hoja.
const nombreDeHoja = (nombre: string) => nombre.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31);

export function construirLibro(hojas: HojaExcel[]): XLSX.WorkBook {
  const libro = XLSX.utils.book_new();
  hojas.forEach((h) => XLSX.utils.book_append_sheet(libro, construirHoja(h), nombreDeHoja(h.nombre)));
  return libro;
}

export function descargarExcel(archivo: string, hojas: HojaExcel[]) {
  XLSX.writeFile(construirLibro(hojas), `${archivo.replace(/[^\w.-]+/g, '_')}.xlsx`);
}
