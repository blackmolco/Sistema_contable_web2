import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { useAppStore } from '../../stores/appStore';
import { useAuthStore } from '../../stores/authStore';
import { apiFetch } from '../../services/httpClient';
import { pendientesEmpresa } from '../../utils/panelInicio';

type Liquidacion = { asientoId: string | null };

export function WidgetPendientes() {
  const navigate = useNavigate();
  const { state } = useApp();
  const empresaId = useAppStore((s) => s.empresaActiva?.id ?? null);
  const rol = useAuthStore((s) => s.user?.rol);
  const acceso = useAuthStore((s) => s.user?.accesoRemuneraciones);
  const veRemuneraciones = rol === 'admin' || rol === 'administrador' || rol === 'supervisor' || acceso !== false;
  const hoy = new Date();
  const periodo = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}`;
  const [indicadoresCargados, setIndicadores] = useState<boolean | null>(null);
  const [sinContabilizar, setSinContabilizar] = useState<number | null>(null);

  useEffect(() => {
    setIndicadores(null);
    setSinContabilizar(null);
    if (!empresaId || !veRemuneraciones) return;
    let cancelado = false;
    apiFetch<unknown>(`/api/indices-previsionales?periodo=${periodo}`)
      .then((r) => { if (!cancelado) setIndicadores(Boolean(r && (r as { periodo?: string }).periodo)); })
      .catch(() => { /* sin dato: no se informa */ });
    apiFetch<Liquidacion[] | { data: Liquidacion[] }>(`/api/trabajadores/liquidaciones?empresaId=${encodeURIComponent(empresaId)}&limit=500`)
      .then((r) => { if (!cancelado) setSinContabilizar((Array.isArray(r) ? r : r.data ?? []).filter((l) => !l.asientoId).length); })
      .catch(() => { /* sin dato: no se informa */ });
    return () => { cancelado = true; };
  }, [empresaId, periodo, veRemuneraciones]);

  const lista = useMemo(
    () => pendientesEmpresa({ asientos: state.asientos ?? [], cuentas: state.cuentas, periodo, indicadoresCargados, liquidacionesSinContabilizar: sinContabilizar }),
    [state.asientos, state.cuentas, periodo, indicadoresCargados, sinContabilizar],
  );

  if (lista.length === 0) {
    return (
      <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 dark:border-emerald-900 dark:bg-emerald-950/40">
        <CheckCircle2 size={18} className="mt-0.5 flex-shrink-0 text-emerald-600" aria-hidden="true" />
        <div>
          <p className="text-sm font-medium text-emerald-900 dark:text-emerald-200">Sin pendientes detectados</p>
          <p className="text-xs text-emerald-800 dark:text-emerald-300">Se revisan comprobantes y remuneraciones. No reemplaza la revisión de las declaraciones.</p>
        </div>
      </div>
    );
  }
  return (
    <ul className="space-y-2">
      {lista.map((p) => (
        <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3 dark:border-amber-900 dark:bg-amber-950/30">
          <div className="flex min-w-0 items-start gap-2">
            <AlertCircle size={16} className="mt-0.5 flex-shrink-0 text-amber-600" aria-hidden="true" />
            <div>
              <p className="text-sm font-medium text-gray-900 dark:text-gray-100">{p.titulo}</p>
              <p className="text-xs text-gray-600 dark:text-gray-400">{p.detalle}</p>
            </div>
          </div>
          <button type="button" onClick={() => navigate(p.destino)} className="min-h-[32px] rounded-lg px-2 text-xs font-semibold text-primary hover:underline dark:text-blue-300">
            {p.accion}
          </button>
        </li>
      ))}
    </ul>
  );
}
