/** Cortes de internet: reintentos de las lecturas y estado de la conexión. */
export class SinConexion extends Error {
  constructor() {
    super('Sin conexión con el servidor. Revisa tu internet.');
    this.name = 'SinConexion';
  }
}

/** Esperas entre intentos de una lectura, en milisegundos. */
export const ESPERAS_LECTURA = [1500, 4000, 8000];

const EVENTO = 'scc:conexion';
let conectado = true;

export const hayConexion = () => conectado;

export function avisarConexion(estado: boolean) {
  if (estado === conectado) return;
  conectado = estado;
  window.dispatchEvent(new CustomEvent<boolean>(EVENTO, { detail: estado }));
}

export function alCambiarConexion(escuchar: (conectado: boolean) => void) {
  const manejar = (e: Event) => escuchar((e as CustomEvent<boolean>).detail);
  window.addEventListener(EVENTO, manejar);
  return () => window.removeEventListener(EVENTO, manejar);
}

const dormir = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Hace la petición y, si es solo una lectura, la repite ante un corte. Guardar
 * no se repite nunca: podría haber llegado al servidor y quedar duplicado.
 */
export async function pedirConReintentos(
  pedir: () => Promise<Response>,
  metodo = 'GET',
  esperas: number[] = ESPERAS_LECTURA,
): Promise<Response> {
  const intentos = ['GET', 'HEAD'].includes(metodo.toUpperCase()) ? esperas : [];
  for (let i = 0; ; i++) {
    try {
      const respuesta = await pedir();
      avisarConexion(true);
      return respuesta;
    } catch (e) {
      // fetch lanza TypeError cuando no llega respuesta; otro error no es un corte.
      if (!(e instanceof TypeError)) throw e;
      if (i >= intentos.length) {
        avisarConexion(false);
        throw new SinConexion();
      }
      await dormir(intentos[i]);
    }
  }
}
