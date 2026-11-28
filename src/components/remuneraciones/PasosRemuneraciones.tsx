import React from 'react';
import { Check } from 'lucide-react';
import { PASOS } from '../../utils/remuneraciones';

export function PasosRemuneraciones({ actual }: { actual: number }) {
  return (
    <ol className="flex flex-wrap gap-2" aria-label="Pasos para liquidar el mes">
      {PASOS.map((paso, i) => {
        const hecho = i < actual;
        const activo = i === actual;
        return (
          <li
            key={paso}
            aria-current={activo ? 'step' : undefined}
            className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm ${
              activo
                ? 'border-primary bg-primary font-semibold text-white'
                : hecho
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                  : 'border-gray-200 bg-white text-gray-500 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-400'
            }`}
          >
            {hecho ? <Check size={14} aria-label="Listo" /> : <span aria-hidden="true">{i + 1}.</span>}
            {paso}
          </li>
        );
      })}
    </ol>
  );
}
