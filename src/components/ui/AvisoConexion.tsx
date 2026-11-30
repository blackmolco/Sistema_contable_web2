import { useCallback, useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';
import { alCambiarConexion, avisarConexion, hayConexion } from '../../services/conexion';
import { API_BASE } from '../../services/httpClient';
import { useAppStore } from '../../stores/appStore';

const REVISAR_CADA_MS = 15_000;

/**
 * Barra que aparece mientras no hay internet. Revisa sola y, al volver, recarga
 * los datos desde el servidor.
 */
export function AvisoConexion() {
  const [conectado, setConectado] = useState(hayConexion);
  const [revisando, setRevisando] = useState(false);
  const addToast = useAppStore((s) => s.addToast);

  const revisar = useCallback(async () => {
    setRevisando(true);
    try {
      const r = await fetch(`${API_BASE}/api/health`, { cache: 'no-store' });
      if (r.ok) avisarConexion(true);
    } catch {
      // sigue sin conexión
    } finally {
      setRevisando(false);
    }
  }, []);

  useEffect(() => alCambiarConexion((estado) => {
    setConectado(estado);
    if (!estado) return;
    // Los datos en pantalla pueden ser antiguos: se vuelven a pedir.
    window.dispatchEvent(new Event('scc:login'));
    addToast({ type: 'success', message: 'Volvió la conexión: datos actualizados.' });
  }), [addToast]);

  useEffect(() => {
    const cortar = () => avisarConexion(false);
    window.addEventListener('offline', cortar);
    window.addEventListener('online', revisar);
    return () => {
      window.removeEventListener('offline', cortar);
      window.removeEventListener('online', revisar);
    };
  }, [revisar]);

  useEffect(() => {
    if (conectado) return;
    const reloj = window.setInterval(revisar, REVISAR_CADA_MS);
    return () => window.clearInterval(reloj);
  }, [conectado, revisar]);

  if (conectado) return null;

  return (
    <div role="alert" className="no-print fixed inset-x-0 bottom-0 z-[100] flex flex-wrap items-center justify-center gap-3 bg-amber-500 px-4 py-3 text-sm font-semibold text-gray-950">
      <WifiOff size={18} aria-hidden />
      <span>Sin conexión. No se puede guardar y los datos pueden estar desactualizados. Se reintenta solo.</span>
      <button type="button" onClick={revisar} disabled={revisando} className="rounded-lg bg-gray-950 px-3 py-1.5 text-white disabled:opacity-60">
        {revisando ? 'Revisando…' : 'Reintentar ahora'}
      </button>
    </div>
  );
}
