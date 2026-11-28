import React from 'react';
import { FileDown } from 'lucide-react';
import { Button } from '../ui/FormElements';
import { formatCurrency } from '../../utils/calculos';
import { LiquidacionGuardada, nombreMes, otrosImponibles } from '../../utils/remuneraciones';

export interface LiquidacionDetalle extends LiquidacionGuardada {
  periodo: string;
  asignacionFamiliar: number;
  descuentoAFP: number;
  descuentoSalud: number;
  descuentoAFC: number;
  descuentoImpuesto: number;
  otrosDescuentos?: number;
  totalDescuentos: number;
  sueldoLiquido: number;
  aporteSis?: number;
  aporteReformaPrevisional?: number;
  aporteMutual?: number;
  aporteAfcEmpresa?: number;
  costoTotalEmpresa?: number;
}

function Fila({ nombre, monto, fuerte }: { nombre: string; monto: number; fuerte?: boolean }) {
  if (!fuerte && !monto) return null;
  return (
    <div className={`flex justify-between gap-3 py-1 text-sm ${fuerte ? 'border-t border-gray-200 font-semibold text-gray-900 dark:border-gray-700 dark:text-gray-100' : 'text-gray-700 dark:text-gray-300'}`}>
      <dt>{nombre}</dt>
      <dd className="font-data tabular-nums">{formatCurrency(monto)}</dd>
    </div>
  );
}

export function DetalleLiquidacion({ liq, salud, generandoPdf, onPdf }: {
  liq: LiquidacionDetalle;
  salud: string;
  generandoPdf: boolean;
  onPdf?: () => void;
}) {
  const aguinaldo = liq.datosIngreso?.aguinaldo || 0;
  const noImponible = liq.colacion + liq.movilizacion + liq.asignacionFamiliar;
  const aportes = (liq.aporteMutual || 0) + (liq.aporteSis || 0) + (liq.aporteReformaPrevisional || 0) + (liq.aporteAfcEmpresa || 0);
  return (
    <section aria-label="Resultado de la liquidación" className="rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-900">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h4 className="font-semibold text-gray-800 dark:text-gray-100">Liquidación de {nombreMes(liq.periodo)}</h4>
        {onPdf && <Button size="sm" variant="secondary" icon={<FileDown size={14} />} loading={generandoPdf} onClick={onPdf}>Descargar PDF</Button>}
      </div>
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <dl>
          <Fila nombre={`Sueldo base (${liq.diasTrabajados} días)`} monto={liq.sueldoBase} />
          <Fila nombre={`Horas extra (${liq.horasExtras})`} monto={liq.montoHorasExtras} />
          <Fila nombre="Bonos imponibles" monto={liq.bonos || 0} />
          <Fila nombre="Aguinaldo" monto={aguinaldo} />
          <Fila nombre="Aguinaldo y otros" monto={otrosImponibles(liq, aguinaldo)} />
          <Fila nombre="Gratificación" monto={liq.gratificacion} />
          <Fila nombre="Total imponible" monto={liq.totalImponible} fuerte />
          <Fila nombre="Colación" monto={liq.colacion} />
          <Fila nombre="Movilización" monto={liq.movilizacion} />
          <Fila nombre="Asignación familiar" monto={liq.asignacionFamiliar} />
          <Fila nombre="Total haberes" monto={liq.totalImponible + noImponible} fuerte />
        </dl>
        <div>
          <dl>
            <Fila nombre="AFP" monto={liq.descuentoAFP} />
            <Fila nombre={salud} monto={liq.descuentoSalud} />
            <Fila nombre="Seguro de cesantía" monto={liq.descuentoAFC} />
            <Fila nombre="Impuesto único" monto={liq.descuentoImpuesto} />
            <Fila nombre="Anticipos" monto={liq.anticipos} />
            <Fila nombre="Préstamos" monto={liq.prestamos} />
            <Fila nombre="Otros descuentos" monto={liq.otrosDescuentos || 0} />
            <Fila nombre="Total descuentos" monto={liq.totalDescuentos} fuerte />
          </dl>
          <div className="mt-3 rounded-lg bg-primary/5 p-3 dark:bg-primary/20">
            <p className="text-xs text-gray-500 dark:text-gray-400">Líquido a pagar</p>
            <p className="font-data text-2xl font-black tabular-nums text-gray-900 dark:text-gray-100">{formatCurrency(liq.sueldoLiquido)}</p>
          </div>
          {aportes > 0 && (
            <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
              Aportes que paga la empresa: <span className="font-data tabular-nums">{formatCurrency(aportes)}</span>
              {liq.costoTotalEmpresa ? <> · Costo total: <span className="font-data tabular-nums">{formatCurrency(liq.costoTotalEmpresa)}</span></> : null}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
