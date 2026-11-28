import { useEffect, useState } from 'react';
import { useAuthStore } from '../stores/authStore';
import { apiFetch } from './httpClient';

/** Si el usuario puede cargar indicadores Previred: admin, o autorizado por él. */
export function usePuedeCargarIndicadores() {
  const rol = useAuthStore(s => s.user?.rol);
  const esAdmin = rol === 'admin' || rol === 'administrador';
  const [autorizado, setAutorizado] = useState(false);
  useEffect(() => {
    if (esAdmin || !rol) return;
    let cancelado = false;
    apiFetch<{ puedeCargar?: boolean }>('/api/indices-previsionales/permiso')
      .then(r => { if (!cancelado) setAutorizado(r?.puedeCargar === true); })
      .catch(() => { if (!cancelado) setAutorizado(false); });
    return () => { cancelado = true; };
  }, [esAdmin, rol]);
  return esAdmin || autorizado;
}
