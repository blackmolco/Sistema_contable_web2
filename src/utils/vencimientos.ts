// Plazos tributarios y laborales de Chile usados en el panel y en Alertas.
// No consideran feriados.

export interface Obligacion {
  id: string;
  titulo: string;
  descripcion: string;
  fechaVencimiento: Date;
  categoria: 'sii' | 'prevision' | 'laboral' | 'municipal';
  prioridad: 'alta' | 'media' | 'baja';
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** Cotizaciones pagadas por internet: día 13, aunque sea fin de semana. `mes` parte en 0. */
export const fechaPrevired = (anio: number, mes: number) => new Date(anio, mes, 13);

/** F29 por internet: día 20; si cae sábado o domingo pasa al lunes. */
export function fechaF29(anio: number, mes: number) {
  const fecha = new Date(anio, mes, 20);
  if (fecha.getDay() === 6) fecha.setDate(22);
  if (fecha.getDay() === 0) fecha.setDate(21);
  return fecha;
}

function ultimoDiaHabil(anio: number, mes: number) {
  const fecha = new Date(anio, mes + 1, 0);
  while (fecha.getDay() === 0 || fecha.getDay() === 6) fecha.setDate(fecha.getDate() - 1);
  return fecha;
}

/** Obligaciones que VENCEN dentro del mes indicado. */
export function obligacionesQueVencen(anio: number, mes: number): Obligacion[] {
  const primero = new Date(anio, mes, 1);
  const y = primero.getFullYear();
  const m = primero.getMonth();
  const anterior = MESES[(m + 11) % 12];
  const clave = `${y}-${m + 1}`;
  const lista: Obligacion[] = [
    { id: `previred-${clave}`, titulo: 'Pago de cotizaciones (Previred)', categoria: 'prevision', prioridad: 'alta', fechaVencimiento: fechaPrevired(y, m),
      descripcion: `AFP, salud, mutual y cesantía de las remuneraciones de ${anterior}. Pago por internet hasta el día 13.` },
    { id: `f29-${clave}`, titulo: 'Formulario 29 (IVA y PPM)', categoria: 'sii', prioridad: 'alta', fechaVencimiento: fechaF29(y, m),
      descripcion: `Declaración y pago de ${anterior}. Por internet hasta el día 20; si no es hábil, pasa al día hábil siguiente.` },
    { id: `sueldos-${clave}`, titulo: 'Pago de remuneraciones', categoria: 'laboral', prioridad: 'alta', fechaVencimiento: ultimoDiaHabil(y, m),
      descripcion: `Sueldos líquidos de ${MESES[m]}. Se paga según el contrato; se muestra el último día hábil.` },
  ];
  if (m === 0 || m === 6) {
    lista.push({ id: `patente-${clave}`, titulo: 'Patente municipal semestral', categoria: 'municipal', prioridad: 'media', fechaVencimiento: new Date(y, m, 31),
      descripcion: 'Patente comercial del semestre. Confirma la fecha con la municipalidad.' });
  }
  if (m === 3) {
    lista.push({ id: `f22-${y}`, titulo: 'Operación Renta (Formulario 22)', categoria: 'sii', prioridad: 'alta', fechaVencimiento: new Date(y, 3, 30),
      descripcion: `Declaración anual de renta del año tributario ${y}. Plazo hasta el 30 de abril.` });
  }
  return lista;
}

/** Lo que vence este mes (incluido lo ya cumplido) y el siguiente, en orden. */
export function calendarioTributario(hoy: Date): Obligacion[] {
  return [0, 1]
    .flatMap((i) => obligacionesQueVencen(hoy.getFullYear(), hoy.getMonth() + i))
    .sort((a, b) => a.fechaVencimiento.getTime() - b.fechaVencimiento.getTime());
}

/** Días de calendario entre hoy y la fecha (0 = hoy, negativo = plazo cumplido). */
export function diasHasta(fecha: Date, hoy: Date) {
  const dia = (f: Date) => Date.UTC(f.getFullYear(), f.getMonth(), f.getDate());
  return Math.round((dia(fecha) - dia(hoy)) / 86_400_000);
}
