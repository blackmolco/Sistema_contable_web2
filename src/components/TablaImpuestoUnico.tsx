import { tablaEnPesos, TRAMOS_IMPUESTO_UNICO, URL_TABLA_SII } from '../utils/impuestoUnico';
import { porcentaje } from '../utils/tributario';
import { formatCurrency } from '../utils/calculos';

/** Tabla mensual del Impuesto Único en pesos, con el tramo marcado. */
export function TablaImpuestoUnico({ utm, tramoActivo }: { utm: number; tramoActivo?: number }) {
  return (
    <div>
      <div className="table-scroll">
        <table className="w-full min-w-[520px] text-sm">
          <thead>
            <tr className="border-b border-gray-200 text-left text-gray-600 dark:border-gray-700 dark:text-gray-300">
              <th className="px-3 py-2 font-medium">En UTM</th>
              <th className="px-3 py-2 text-right font-medium">Desde</th>
              <th className="px-3 py-2 text-right font-medium">Hasta</th>
              <th className="px-3 py-2 text-right font-medium">Factor</th>
              <th className="px-3 py-2 text-right font-medium">Rebaja</th>
            </tr>
          </thead>
          <tbody>
            {tablaEnPesos(utm).map((t, i) => (
              <tr key={t.tramo} aria-current={t.tramo === tramoActivo ? 'true' : undefined}
                className={`border-b border-gray-100 dark:border-gray-800 ${t.tramo === tramoActivo ? 'bg-primary/10 font-semibold' : ''}`}>
                <td className="px-3 py-2">{t.hasta === Infinity ? `Más de ${TRAMOS_IMPUESTO_UNICO[i - 1].hasta}` : `Hasta ${String(TRAMOS_IMPUESTO_UNICO[i].hasta).replace('.', ',')}`}</td>
                <td className="px-3 py-2 text-right font-data">{formatCurrency(t.desde)}</td>
                <td className="px-3 py-2 text-right font-data">{t.hasta === Infinity ? 'y más' : formatCurrency(t.hasta)}</td>
                <td className="px-3 py-2 text-right">{t.factor ? porcentaje(t.factor) : 'Exento'}</td>
                <td className="px-3 py-2 text-right font-data">{formatCurrency(t.rebaja)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-gray-500">
        Montos calculados con UTM {formatCurrency(utm)}.{' '}
        <a href={URL_TABLA_SII} target="_blank" rel="noreferrer" className="font-semibold text-primary underline dark:text-blue-300">Ver la tabla oficial en el SII</a>
      </p>
    </div>
  );
}
