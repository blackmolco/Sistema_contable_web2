import { useCallback, useRef, useState } from 'react';
import { useApp } from '../context/AppContext';
import { AsientoContable } from '../types';

/**
 * Guarda un comprobante y solo avisa el éxito cuando el servidor lo confirma.
 * Mientras tanto ignora un segundo clic, para no crearlo dos veces.
 */
export function useGuardarAsiento() {
  const { guardarAsiento, showToast } = useApp();
  const enCurso = useRef(false);
  const [guardando, setGuardando] = useState(false);

  const guardar = useCallback(async (
    asiento: AsientoContable,
    exito: (guardado: AsientoContable) => [titulo: string, mensaje: string],
  ): Promise<boolean> => {
    if (enCurso.current) return false;
    enCurso.current = true;
    setGuardando(true);
    try {
      const guardado = await guardarAsiento(asiento);
      showToast('success', ...exito(guardado));
      return true;
    } catch (e) {
      showToast('error', 'No se guardó el comprobante', e instanceof Error ? e.message : 'Error inesperado');
      return false;
    } finally {
      enCurso.current = false;
      setGuardando(false);
    }
  }, [guardarAsiento, showToast]);

  return { guardar, guardando };
}
