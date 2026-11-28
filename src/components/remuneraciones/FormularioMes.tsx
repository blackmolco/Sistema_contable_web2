import React from 'react';
import { MontoInput } from '../ui/FormElements';
import { DatosMes } from '../../utils/remuneraciones';

type Campo = { clave: keyof DatosMes; label: string; ayuda?: string; tipo: 'numero' | 'monto' };

const GRUPOS: { titulo: string; campos: Campo[] }[] = [
  { titulo: 'Asistencia', campos: [
    { clave: 'diasTrabajados', label: 'Días trabajados', tipo: 'numero', ayuda: '30 si trabajó el mes completo. Resta licencias y faltas.' },
    { clave: 'horasSemanales', label: 'Jornada semanal (horas)', tipo: 'numero', ayuda: 'Se usa para valorizar las horas extra.' },
    { clave: 'horasExtra', label: 'Horas extra', tipo: 'numero', ayuda: 'Cantidad de horas, no el monto.' },
  ] },
  { titulo: 'Haberes', campos: [
    { clave: 'sueldoBase', label: 'Sueldo base', tipo: 'monto', ayuda: 'Viene de la ficha. Un cambio aquí vale solo para este mes.' },
    { clave: 'colacion', label: 'Colación', tipo: 'monto' },
    { clave: 'movilizacion', label: 'Movilización', tipo: 'monto' },
    { clave: 'bonos', label: 'Bonos imponibles', tipo: 'monto' },
    { clave: 'aguinaldo', label: 'Aguinaldo', tipo: 'monto' },
  ] },
  { titulo: 'Descuentos', campos: [
    { clave: 'anticipos', label: 'Anticipos', tipo: 'monto', ayuda: 'Dinero ya entregado a cuenta de este sueldo.' },
    { clave: 'prestamos', label: 'Préstamos', tipo: 'monto', ayuda: 'Cuota que se descuenta este mes.' },
  ] },
];

export function FormularioMes({ idBase, datos, soloLectura, onCambio }: {
  idBase: string;
  datos: DatosMes;
  soloLectura: boolean;
  onCambio: (datos: DatosMes) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
      {GRUPOS.map((grupo) => (
        <fieldset key={grupo.titulo} className="min-w-0 space-y-3" disabled={soloLectura}>
          <legend className="mb-2 text-sm font-semibold text-gray-800 dark:text-gray-100">{grupo.titulo}</legend>
          {grupo.campos.map((c) => {
            const id = `${idBase}-${c.clave}`;
            return (
              <div key={c.clave}>
                <label htmlFor={id} className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">{c.label}</label>
                {c.tipo === 'monto' ? (
                  <MontoInput id={id} value={datos[c.clave]} onChange={(v) => onCambio({ ...datos, [c.clave]: v })} placeholder="0" disabled={soloLectura} className="dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100 dark:disabled:bg-gray-800 dark:disabled:text-gray-500" />
                ) : (
                  <input
                    id={id}
                    type="number"
                    min={0}
                    step={c.clave === 'horasExtra' ? 0.5 : 1}
                    value={datos[c.clave]}
                    onChange={(e) => onCambio({ ...datos, [c.clave]: Number(e.target.value) })}
                    className="cc-field w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-gray-900 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:cursor-not-allowed disabled:bg-gray-50 disabled:text-gray-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
                  />
                )}
                {c.ayuda && <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{c.ayuda}</p>}
              </div>
            );
          })}
        </fieldset>
      ))}
    </div>
  );
}
