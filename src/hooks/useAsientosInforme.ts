import { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { asientosParaInforme } from '../utils/informes';

/** Comprobantes de un informe: parte siempre sin los pendientes. */
export function useAsientosInforme() {
  const { state } = useApp();
  const [incluirPendientes, setIncluirPendientes] = useState(false);
  const asientos = useMemo(() => asientosParaInforme(state.asientos, incluirPendientes), [state.asientos, incluirPendientes]);
  return { asientos, incluirPendientes, setIncluirPendientes };
}
