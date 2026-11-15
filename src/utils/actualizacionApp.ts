// Actualizacion automatica de la app (PWA): cuando se publica una version nueva,
// las pestañas abiertas la recogen solas, sin que el usuario tenga que forzar la
// recarga (Ctrl+Shift+R) ni cerrar el navegador.
//
//  1. vigilarActualizaciones(): una pestaña abierta nunca "navega" (es una SPA),
//     asi que el navegador no vuelve a preguntar por una version nueva. Aqui se
//     pregunta cada 15 minutos y cada vez que el usuario vuelve a la pestaña.
//  2. recargarCuandoSeaSeguro(): la version nueva se activa sola (skipWaiting en
//     vite.config.ts) pero la pagina que esta en pantalla sigue siendo la vieja. Se
//     recarga cuando no hay riesgo de pisar lo que el usuario esta haciendo.

const MS_REVISION = 15 * 60 * 1000;      // cada cuanto se pregunta si hay version nueva
const MS_RECIEN_ABIERTA = 60 * 1000;     // primer minuto: aun no empezo a trabajar
const MS_INACTIVO = 3 * 60 * 1000;       // sin tocar nada por 3 minutos = se fue
const MS_REINTENTO = 30 * 1000;

export interface ContextoRecarga {
  haySesion: boolean;      // false = pantalla de ingreso: no hay nada que perder
  msDesdeAbierta: number;
  msInactivo: number;      // tiempo desde el ultimo clic/tecla
  editando: boolean;       // hay un campo de texto con el foco
}

/** Regla pura (se prueba aparte): ¿se puede recargar sin molestar? */
export function puedeRecargar(c: ContextoRecarga): boolean {
  if (!c.haySesion) return true;
  if (c.msDesdeAbierta < MS_RECIEN_ABIERTA) return true;
  if (c.editando) return false;
  return c.msInactivo >= MS_INACTIVO;
}

let ultimaActividad = Date.now();
let vigilando = false;

function marcarActividad() { ultimaActividad = Date.now(); }

// Se registra al cargar el modulo para que la inactividad se mida desde el principio.
if (typeof window !== 'undefined') {
  for (const evento of ['pointerdown', 'keydown', 'input']) {
    window.addEventListener(evento, marcarActividad, { passive: true, capture: true });
  }
}

function leerContexto(): ContextoRecarga {
  const el = document.activeElement as HTMLElement | null;
  const editando = !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
  let haySesion = false;
  try { haySesion = !!sessionStorage.getItem('auth_token'); } catch { /* sin acceso a storage: se trata como con sesion */ haySesion = true; }
  return { haySesion, msDesdeAbierta: performance.now(), msInactivo: Date.now() - ultimaActividad, editando };
}

/** Se llama cuando la version nueva ya tomo el control; recarga en cuanto sea seguro. */
export function recargarCuandoSeaSeguro(): void {
  const intentar = () => {
    if (!puedeRecargar(leerContexto())) return false;
    window.location.reload();
    return true;
  };
  if (intentar()) return;
  const temporizador = window.setInterval(() => { if (intentar()) window.clearInterval(temporizador); }, MS_REINTENTO);
  // Al volver a la pestaña tras un rato ausente suele poder recargarse al tiro.
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') intentar(); });
}

/** Pregunta periodicamente (y al volver a la pestaña) si hay una version nueva. */
export function vigilarActualizaciones(registro: ServiceWorkerRegistration): void {
  if (vigilando) return;
  vigilando = true;
  const revisar = () => { if (navigator.onLine) registro.update().catch(() => { /* sin red o sin cambios */ }); };
  window.setInterval(revisar, MS_REVISION);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') revisar(); });
}
