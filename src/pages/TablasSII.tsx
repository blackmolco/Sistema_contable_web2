import { Card } from '../components/ui/Cards';
import { TablaImpuestoUnico } from '../components/TablaImpuestoUnico';
import { useUtmVigente } from '../hooks/useUtmVigente';
import { formatCurrency } from '../utils/calculos';

const nombrePeriodo = (periodo: string) => {
  const [anio, mes] = periodo.split('-').map(Number);
  return new Date(anio, mes - 1, 1).toLocaleDateString('es-CL', { month: 'long', year: 'numeric' });
};

export default function TablasSII() {
  const { vigente, cargando } = useUtmVigente();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">Tablas SII</h1>
        <p className="text-sm text-gray-500 mt-1">Impuesto Único de Segunda Categoría, tabla mensual</p>
      </div>

      {cargando ? (
        <Card><p className="py-8 text-center text-sm text-gray-500">Cargando la UTM…</p></Card>
      ) : !vigente ? (
        <Card>
          <p role="alert" className="py-8 text-center text-sm text-gray-600 dark:text-gray-300">
            No hay una UTM cargada. Súbela en Indicadores Previred y vuelve a esta pantalla.
          </p>
        </Card>
      ) : (
        <Card title={`UTM ${formatCurrency(vigente.valorUtm)} · ${nombrePeriodo(vigente.periodo)}`}>
          <TablaImpuestoUnico utm={vigente.valorUtm} />
        </Card>
      )}
    </div>
  );
}
