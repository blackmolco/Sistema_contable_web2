import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../services/httpClient';
import { getEmpresaActivaId } from '../utils/empresaStorage';
import { useApp } from '../context/AppContext';
import type { Regimen } from '../utils/tributario';

export interface ConfigTributaria {
  regimen: Regimen | null;
  /** En porcentaje: 0,125 es 0,125%. */
  tasaPpm: number | null;
}

/** Régimen y PPM de la empresa activa, guardados en el servidor. */
export function useConfigTributaria() {
  const { showToast } = useApp();
  const [config, setConfig] = useState<ConfigTributaria>({ regimen: null, tasaPpm: null });
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<ConfigTributaria>(`/api/config-tributaria?empresaId=${encodeURIComponent(getEmpresaActivaId())}`)
      .then((c) => setConfig({ regimen: c?.regimen ?? null, tasaPpm: c?.tasaPpm ?? null }))
      .catch((e) => setError(e instanceof Error ? e.message : 'No se pudo cargar la configuración tributaria'))
      .finally(() => setCargando(false));
  }, []);

  const guardar = useCallback(async (cambios: Partial<ConfigTributaria>) => {
    try {
      const guardada = await apiFetch<ConfigTributaria>('/api/config-tributaria', {
        method: 'PUT', body: JSON.stringify({ ...cambios, empresaId: getEmpresaActivaId() }),
      });
      setConfig(guardada);
      setError(null);
      showToast('success', 'Guardado', 'Quedó registrado para esta empresa.');
    } catch (e) {
      showToast('error', 'No se guardó', e instanceof Error ? e.message : 'Error inesperado');
    }
  }, [showToast]);

  return { config, cargando, error, guardar };
}
