import { useAppStore } from '../stores';
import { REGIMENES, type Regimen } from '../utils/tributario';
import type { ConfigTributaria } from '../hooks/useConfigTributaria';

interface Props {
  config: ConfigTributaria;
  cargando: boolean;
  error: string | null;
  guardar: (cambios: Partial<ConfigTributaria>) => Promise<void>;
}

/** Régimen tributario de la empresa activa; se guarda al elegirlo. */
export function SelectorRegimen({ config, cargando, error, guardar }: Props) {
  const empresa = useAppStore((s) => s.empresaActiva?.razonSocial ?? 'la empresa');
  return (
    <div className="no-print flex flex-wrap items-center gap-3 rounded-xl border border-gray-200 bg-white p-4 text-sm dark:border-gray-700 dark:bg-gray-900">
      <label className="font-medium text-gray-700 dark:text-gray-200">
        Régimen tributario de {empresa}
        <select
          value={config.regimen ?? ''}
          disabled={cargando}
          onChange={(e) => guardar({ regimen: (e.target.value || null) as Regimen | null })}
          className="mt-1 block rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm dark:border-gray-700 dark:bg-gray-900"
        >
          <option value="">Sin definir</option>
          {REGIMENES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
        </select>
      </label>
      {error && <span role="alert" className="text-red-700">{error}</span>}
    </div>
  );
}
