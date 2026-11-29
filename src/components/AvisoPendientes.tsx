import { Link } from 'react-router-dom';

/** Dice cuantos comprobantes pendientes quedaron fuera, o marca el informe como borrador. */
export function AvisoPendientes({ cantidad, incluir, onCambiar }: {
  cantidad: number;
  incluir: boolean;
  onCambiar: (incluir: boolean) => void;
}) {
  if (cantidad === 0) return null;
  const uno = cantidad === 1;
  const comprobantes = `${cantidad} comprobante${uno ? '' : 's'} pendiente${uno ? '' : 's'}`;
  return (
    // El borrador se imprime marcado; el aviso de lo que quedo fuera, no.
    <div role="status" className={`flex w-full flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200 ${incluir ? '' : 'no-print'}`}>
      <p>
        {incluir
          ? <><strong>BORRADOR:</strong> incluye {comprobantes} de contabilizar.</>
          : <>{comprobantes} de este período no {uno ? 'está incluido' : 'están incluidos'}.</>}
      </p>
      <div className="no-print flex flex-wrap items-center gap-4">
        <label className="flex cursor-pointer items-center gap-2 font-medium">
          <input type="checkbox" className="h-4 w-4" checked={incluir} onChange={(e) => onCambiar(e.target.checked)} />
          Incluir pendientes (borrador)
        </label>
        <Link to="/asientos?estado=pendiente" className="font-medium underline">Revisar pendientes</Link>
      </div>
    </div>
  );
}
