import { SinConexion } from './conexion';

export interface SyncErrorDetail {
  operacion: string;
  mensaje: string;
}

export function reportSyncError(operacion: string, error: unknown) {
  const mensaje = error instanceof Error ? error.message : 'No fue posible guardar en el servidor';
  console.error(`[sincronizacion] ${operacion}:`, error);
  // Un corte al cargar ya lo dice la barra de "Sin conexión": no se repite en avisos.
  if (error instanceof SinConexion && operacion.startsWith('cargar ')) return;
  window.dispatchEvent(new CustomEvent<SyncErrorDetail>('scc:sync-error', {
    detail: { operacion, mensaje },
  }));
}
