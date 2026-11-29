import { useCallback, useRef } from 'react';
import { useApp } from '../context/AppContext';
import { useConfirm } from '../components/ui/ConfirmDialog';
import { comprobanteVigente } from '../utils/comprobantes';

/**
 * Papelera de documentos y honorarios. Siempre pregunta antes. Si el registro
 * tiene un comprobante vigente no se borra: se anulan los dos, para que los
 * libros nunca queden con un comprobante sin respaldo.
 */
export function useQuitarRegistro() {
  const { state, cambiarEstadoAsiento, showToast } = useApp();
  const confirmar = useConfirm();
  const enCurso = useRef(false);

  return useCallback(async (registro: {
    asientoId?: string;
    /** Cómo nombrarlo: "la factura N° 12", "la boleta de Ana". */
    nombre: string;
    eliminar: () => Promise<void>;
  }) => {
    if (enCurso.current) return;
    enCurso.current = true;
    try {
      const asiento = comprobanteVigente(registro.asientoId, state.asientos);
      if (asiento) {
        const numero = asiento.numero ? `#${asiento.numero}` : 'asociado';
        if (!await confirmar({
          title: 'Anular registro',
          message: `${registro.nombre} tiene el comprobante ${numero}. No se borra: se anulan ambos y quedan en el historial.`,
          confirmText: 'Sí, anular', variant: 'warning',
        })) return;
        await cambiarEstadoAsiento(asiento.id, 'anulado');
        showToast('success', 'Anulado', `Se anularon el registro y su comprobante ${numero}.`);
        // Recarga desde el servidor: el documento también cambió de estado.
        window.dispatchEvent(new Event('scc:login'));
        return;
      }
      if (!await confirmar({
        title: 'Eliminar definitivamente',
        message: `Se eliminará ${registro.nombre}. No se puede deshacer.`,
        confirmText: 'Sí, eliminar', variant: 'danger',
      })) return;
      await registro.eliminar();
      showToast('success', 'Eliminado', `Se eliminó ${registro.nombre}.`);
    } catch (e) {
      showToast('error', 'No se pudo completar', e instanceof Error ? e.message : 'Error inesperado');
    } finally {
      enCurso.current = false;
    }
  }, [state.asientos, cambiarEstadoAsiento, confirmar, showToast]);
}
