import React from 'react';
import { CheckCircle2, Landmark, Undo2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../ui/FormElements';
import { formatCurrency, formatDate } from '../../utils/calculos';
import { nombreMes } from '../../utils/remuneraciones';

export interface VistaPrevia {
  fecha?: string;
  glosa?: string;
  // Sin detalles: el servidor aun no sabe armar la vista previa.
  detalles?: { cuentaCodigo: string; cuentaNombre: string; debe: number; haber: number; nombreAuxiliar?: string }[];
}

export function PanelContabilizar({
  periodo, pendientes, centralizadas, comprobantes, porPagar, sinCalcular, vistaPrevia,
  cargandoVista, centralizando, descentralizando, onVer, onVolver, onConfirmar, onDeshacer,
}: {
  periodo: string;
  pendientes: number;
  centralizadas: number;
  comprobantes: { id: string; numero: number }[];
  porPagar: number | null;
  sinCalcular: string[];
  vistaPrevia: VistaPrevia | null;
  cargandoVista: boolean;
  centralizando: boolean;
  descentralizando: boolean;
  onVer: () => void;
  onVolver: () => void;
  onConfirmar: () => void;
  onDeshacer: () => void;
}) {
  const navigate = useNavigate();
  const mes = nombreMes(periodo);
  const detalles = vistaPrevia?.detalles;
  const total = (lado: 'debe' | 'haber') => (detalles ?? []).reduce((s, d) => s + d[lado], 0);
  const tarjeta = 'rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-900';
  const titulo = 'text-sm font-semibold text-gray-800 dark:text-gray-100';
  const nota = 'text-xs text-gray-500 dark:text-gray-400';

  return (
    <div className="space-y-3">
      {sinCalcular.length > 0 && (
        <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          Hay cambios sin calcular de {sinCalcular.join(', ')}. No se incluyen hasta que presiones «Calcular y guardar».
        </p>
      )}

      {centralizadas > 0 && (
        <div className={`${tarjeta} flex flex-wrap items-center justify-between gap-3`}>
          <div>
            <p className={`${titulo} flex items-center gap-1.5`}>
              <CheckCircle2 size={16} className="text-emerald-600" aria-hidden="true" />
              {centralizadas} liquidación(es) de {mes} contabilizada(s)
            </p>
            <p className={nota}>
              {porPagar === null ? 'Actualizando el saldo por pagar…' : porPagar < 1 ? 'Sueldos pagados.' : `Pendiente de pago: ${formatCurrency(porPagar)}`}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="ghost" size="sm" icon={<Undo2 size={14} />} loading={descentralizando} onClick={onDeshacer}>Deshacer contabilización</Button>
            {comprobantes.map((c) => (
              <Button key={c.id} variant="secondary" size="sm" onClick={() => navigate(`/asientos?asientoId=${encodeURIComponent(c.id)}`)}>
                Ver comprobante {c.numero}
              </Button>
            ))}
            {porPagar !== null && porPagar >= 1 && (
              <Button size="sm" variant={pendientes > 0 ? 'secondary' : 'primary'} onClick={() => navigate('/asientos?nuevo=1')}>Registrar pago</Button>
            )}
          </div>
        </div>
      )}

      {pendientes > 0 && !vistaPrevia && (
        <div className={`${tarjeta} flex flex-wrap items-center justify-between gap-3`}>
          <div>
            <p className={titulo}>{pendientes} liquidación(es) lista(s) para contabilizar</p>
            <p className={nota}>Antes de registrar verás el comprobante.</p>
          </div>
          <Button icon={<Landmark size={16} />} loading={cargandoVista} onClick={onVer}>Contabilizar {mes}</Button>
        </div>
      )}

      {pendientes > 0 && vistaPrevia && (
        <div className={tarjeta}>
          <p className={titulo}>Así quedará el comprobante de {mes}</p>
          {detalles ? (
            <>
              <p className={`${nota} mb-2`}>{vistaPrevia.glosa} · con fecha {vistaPrevia.fecha ? formatDate(`${vistaPrevia.fecha}T12:00:00`) : ''}</p>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs text-gray-500 dark:text-gray-400">
                      <th className="py-1 pr-3 font-medium">Cuenta</th><th className="py-1 pl-3 text-right font-medium">Debe</th><th className="py-1 pl-3 text-right font-medium">Haber</th>
                    </tr>
                  </thead>
                  <tbody className="text-gray-700 dark:text-gray-300">
                    {detalles.map((d, i) => (
                      <tr key={i} className="border-t border-gray-100 dark:border-gray-800">
                        <td className="py-1.5 pr-3">
                          <span className="font-data text-xs text-gray-500">{d.cuentaCodigo}</span> {d.cuentaNombre}
                          {d.nombreAuxiliar && <span className="block text-xs text-gray-500">{d.nombreAuxiliar}</span>}
                        </td>
                        <td className="py-1.5 pl-3 text-right font-data tabular-nums">{d.debe ? formatCurrency(d.debe) : ''}</td>
                        <td className="py-1.5 pl-3 text-right font-data tabular-nums">{d.haber ? formatCurrency(d.haber) : ''}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-gray-200 font-semibold text-gray-900 dark:border-gray-700 dark:text-gray-100">
                      <td className="py-1.5 pr-3">Totales</td>
                      <td className="py-1.5 pl-3 text-right font-data tabular-nums">{formatCurrency(total('debe'))}</td>
                      <td className="py-1.5 pl-3 text-right font-data tabular-nums">{formatCurrency(total('haber'))}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </>
          ) : (
            <p className={`${nota} mt-1`}>La vista previa no está disponible todavía. Puedes confirmar y revisar el comprobante después.</p>
          )}
          <div className="mt-3 flex justify-end gap-2">
            <Button variant="secondary" onClick={onVolver} disabled={centralizando}>Volver</Button>
            <Button loading={centralizando} onClick={onConfirmar}>Confirmar</Button>
          </div>
        </div>
      )}

      {pendientes === 0 && centralizadas === 0 && (
        <p className={nota}>Ingresa los datos del mes y presiona «Calcular y guardar» para continuar.</p>
      )}
    </div>
  );
}
