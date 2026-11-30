import { useEffect, useState } from 'react';
import { apiFetch } from '../services/httpClient';

interface Indice { periodo: string; valorUtm: number }

/**
 * UTM del último mes cargado en Indicadores Previred que no sea futuro.
 * `null` si todavía no se pudo leer.
 */
export function useUtmVigente() {
  const [vigente, setVigente] = useState<Indice | null>(null);
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    const hoy = new Date();
    const periodo = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}`;
    apiFetch<Indice[]>('/api/indices-previsionales')
      .then((lista) => {
        const usable = (lista ?? [])
          .filter((i) => i.valorUtm > 0 && i.periodo <= periodo)
          .sort((a, b) => b.periodo.localeCompare(a.periodo))[0];
        setVigente(usable ?? null);
      })
      .catch(() => setVigente(null))
      .finally(() => setCargando(false));
  }, []);

  return { vigente, cargando };
}
