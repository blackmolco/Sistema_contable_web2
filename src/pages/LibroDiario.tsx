import React, { useState } from 'react';
import { Book, Search, Calendar, Printer, FileSpreadsheet } from 'lucide-react';
import { Card } from '../components/ui/Cards';
import { Badge } from '../components/ui/Cards';
import { Button, Input, Select } from '../components/ui/FormElements';
import { useApp } from '../context/AppContext';
import { formatCurrency, formatDate } from '../utils/calculos';
import { anioMesDe } from '../utils/periodo';
import { useAsientosInforme } from '../hooks/useAsientosInforme';
import { AvisoPendientes } from '../components/AvisoPendientes';
import { pendientesEntre } from '../utils/informes';
import { generarPDFAsientos } from '../services/reportesPdf';
import { descargarExcel } from '../utils/excel';
import { hojaDiario } from '../utils/librosExcel';
import { useEncabezadoLibro } from '../hooks/useEncabezadoLibro';

const MESES_OPTIONS = [
  { value: '0', label: 'Todos los meses' },
  { value: '1', label: 'Enero' },
  { value: '2', label: 'Febrero' },
  { value: '3', label: 'Marzo' },
  { value: '4', label: 'Abril' },
  { value: '5', label: 'Mayo' },
  { value: '6', label: 'Junio' },
  { value: '7', label: 'Julio' },
  { value: '8', label: 'Agosto' },
  { value: '9', label: 'Septiembre' },
  { value: '10', label: 'Octubre' },
  { value: '11', label: 'Noviembre' },
  { value: '12', label: 'Diciembre' },
];

const TIPO_VARIANT: Record<string, 'success' | 'danger' | 'info' | 'default'> = {
  ingreso: 'success',
  egreso: 'danger',
  traspaso: 'info',
};

const TIPO_LABEL: Record<string, string> = {
  ingreso: 'Ingreso',
  egreso: 'Egreso',
  traspaso: 'Traspaso',
};

export default function LibroDiario() {
  const { state } = useApp();
  const encabezado = useEncabezadoLibro();
  const { asientos, incluirPendientes, setIncluirPendientes } = useAsientosInforme();
  const [searchTerm, setSearchTerm] = useState('');
  const [mesFiltro, setMesFiltro] = useState('0');
  // Sin año por defecto, "Enero" mezclaba enero de todos los años bajo un
  // mismo listado. Se acota al año en curso; el selector se arma con los
  // años que realmente tienen asientos, para no perder datos antiguos.
  const anioActual = new Date().getFullYear();
  const aniosDisponibles = Array.from(
    new Set(state.asientos.map((a) => anioMesDe(a.fecha)?.anio ?? new Date(a.fecha).getFullYear()))
  ).sort((a, b) => b - a);
  if (!aniosDisponibles.includes(anioActual)) aniosDisponibles.unshift(anioActual);
  const [anioFiltro, setAnioFiltro] = useState(String(anioActual));

  const mesFiltroNum = Number(mesFiltro);
  const anioFiltroNum = Number(anioFiltro);

  const mesTexto = String(mesFiltroNum).padStart(2, '0');
  const pendientes = pendientesEntre(
    state.asientos,
    `${anioFiltro}-${mesFiltroNum ? mesTexto : '01'}-01`,
    `${anioFiltro}-${mesFiltroNum ? mesTexto : '12'}-31`,
  );
  const esBorrador = incluirPendientes && pendientes > 0;

  const asientosOrdenados = [...asientos]
    .filter(a => {
      const periodo = anioMesDe(a.fecha); // por texto: new Date() corre el dia 1 al mes anterior
      const coincideAnio = periodo?.anio === anioFiltroNum;
      const coincideMes = periodo?.mes === mesFiltroNum || mesFiltroNum === 0;
      const coincideBusqueda =
        a.glosa.toLowerCase().includes(searchTerm.toLowerCase()) ||
        a.numero.toString().includes(searchTerm);
      return coincideAnio && coincideMes && coincideBusqueda;
    })
    .sort((a, b) => new Date(a.fecha).getTime() - new Date(b.fecha).getTime());

  const totalDebePeriodo = asientosOrdenados.reduce((sum, a) => sum + a.totalDebe, 0);
  const totalHaberPeriodo = asientosOrdenados.reduce((sum, a) => sum + a.totalHaber, 0);

  const mesLabel = MESES_OPTIONS.find(m => m.value === mesFiltro)?.label ?? 'Todos los meses';

  const descargarDiario = () => {
    const periodo = mesFiltroNum ? `${mesLabel} ${anioFiltro}` : `Año ${anioFiltro}`;
    const filtro = searchTerm ? ` · Búsqueda: ${searchTerm}` : '';
    descargarExcel(
      `Libro_Diario_${anioFiltro}${mesFiltroNum ? `-${mesTexto}` : ''}${esBorrador ? '_BORRADOR' : ''}`,
      [hojaDiario(asientosOrdenados, encabezado('LIBRO DIARIO', periodo + filtro, esBorrador))],
    );
  };

  const handlePrint = () => {
    if (asientosOrdenados.length === 0) return;
    generarPDFAsientos(
      asientosOrdenados.map((a) => ({
        fecha: a.fecha,
        numero: a.numero,
        glosa: a.glosa,
        detalles: a.detalles.map((d) => ({
          cuenta: d.cuentaCodigo,
          nombre: d.cuentaNombre,
          debe: d.debe,
          haber: d.haber,
        })),
        totalDebe: a.totalDebe,
        totalHaber: a.totalHaber,
      })),
      esBorrador,
    );
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto libro-diario-container">
      <style>{`
        @media print {
          body * { visibility: hidden; }
          .libro-diario-container, .libro-diario-container * { visibility: visible; }
          .libro-diario-container { position: absolute; left: 0; top: 0; width: 100%; }
          .no-print { display: none !important; }
        }
      `}</style>

      {/* Header */}
      <div className="page-header no-print">
        <div className="flex items-center gap-3">
          <div>
            <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">Libro Diario</h1>
            <p className="page-header-subtitle">
              Registro cronológico de todos los comprobantes contables
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button icon={<FileSpreadsheet size={16} />} onClick={descargarDiario} disabled={asientosOrdenados.length === 0}>
            Descargar Excel
          </Button>
          <Button
            variant="secondary"
            icon={<Printer size={16} />}
            onClick={handlePrint}
            disabled={asientosOrdenados.length === 0}
            title={asientosOrdenados.length === 0 ? 'No hay asientos en el período' : undefined}
          >
            Imprimir Folio
          </Button>
        </div>
      </div>

      {/* Filtros */}
      <Card className="filter-bar no-print">
        <div className="flex flex-col md:flex-row gap-4 items-end">
          <div className="flex-1">
            <Input
              label="Buscar por Glosa o Número"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Ej: Pago arriendo..."
              leftIcon={<Search size={16} />}
            />
          </div>
          <div className="w-full md:w-36">
            <Select
              label="Año"
              value={anioFiltro}
              onChange={(e) => setAnioFiltro(e.target.value)}
              options={aniosDisponibles.map((a) => ({ value: String(a), label: String(a) }))}
            />
          </div>
          <div className="w-full md:w-52">
            <Select
              label="Filtrar por Mes"
              value={mesFiltro}
              onChange={(e) => setMesFiltro(e.target.value)}
              options={MESES_OPTIONS}
            />
          </div>
        </div>
        {searchTerm && (
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-3">
            {asientosOrdenados.length} resultado{asientosOrdenados.length !== 1 ? 's' : ''} para &quot;{searchTerm}&quot;
          </p>
        )}
      </Card>

      <AvisoPendientes cantidad={pendientes} incluir={incluirPendientes} onCambiar={setIncluirPendientes} />

      {/* Vista Imprimible del Libro */}
      <div className="bg-white dark:bg-gray-900 rounded-xl shadow-sm border border-gray-200 dark:border-gray-800 overflow-hidden print:border-none print:shadow-none">
        {/* Cabecera del Documento */}
        <div className="p-6 border-b border-gray-200 dark:border-gray-800 text-center">
          <h2 className="text-2xl font-bold uppercase tracking-wider text-gray-900 dark:text-gray-100">LIBRO DIARIO</h2>
          <p className="text-sm text-gray-600 dark:text-gray-300 mt-1">
            {state.configuracion.razonSocial} — RUT: {state.configuracion.rut}
          </p>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">Período: {mesLabel} {anioFiltro}</p>
        </div>

        <div className="overflow-x-auto overflow-y-auto max-h-[70vh]">
          <table className="w-full table-modern">
            <thead className="sticky top-0 z-10 bg-white dark:bg-gray-800">
              <tr>
                <th className="w-24">Fecha</th>
                <th className="w-20">N° Comp.</th>
                <th className="w-24">Cuenta</th>
                <th>Detalle / Glosa</th>
                <th className="text-right w-32">Debe</th>
                <th className="text-right w-32">Haber</th>
              </tr>
            </thead>
            <tbody>
              {asientosOrdenados.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-16 text-center">
                    <div className="flex flex-col items-center gap-3">
                      <div className="w-12 h-12 rounded-full bg-gray-100 dark:bg-gray-800 flex items-center justify-center">
                        <Book size={22} className="text-gray-400 dark:text-gray-500" />
                      </div>
                      <p className="text-sm font-medium text-gray-500 dark:text-gray-400">Sin asientos en este período</p>
                      <p className="text-xs text-gray-400 dark:text-gray-500">Ajusta el filtro o crea un nuevo asiento</p>
                    </div>
                  </td>
                </tr>
              ) : (
                asientosOrdenados.map((asiento) => (
                  <React.Fragment key={asiento.id}>
                    {/* Fila Cabecera del Asiento */}
                    <tr className="bg-blue-50/50 dark:bg-blue-950/30 border-t border-gray-200 dark:border-gray-800">
                      <td className="p-3 text-xs font-medium text-gray-900 dark:text-gray-100 whitespace-nowrap">
                        {formatDate(asiento.fecha)}
                      </td>
                      <td className="p-3 text-xs font-data font-bold text-primary dark:text-blue-400">
                        {asiento.numero.toString().padStart(4, '0')}
                      </td>
                      <td colSpan={4} className="p-3">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium text-gray-700 dark:text-gray-300 italic">{asiento.glosa}</span>
                          {asiento.tipo && (
                            <Badge
                              variant={TIPO_VARIANT[asiento.tipo] ?? 'default'}
                              size="sm"
                            >
                              {TIPO_LABEL[asiento.tipo] ?? asiento.tipo}
                            </Badge>
                          )}
                        </div>
                      </td>
                    </tr>

                    {/* Detalle de cuentas */}
                    {asiento.detalles.map((detalle) => (
                      <tr key={detalle.id} className="border-b border-gray-100 dark:border-gray-800 last:border-b-0 text-sm odd:bg-gray-50/50 dark:odd:bg-gray-800/30 hover:bg-blue-50 dark:hover:bg-gray-700/50">
                        <td colSpan={2}></td>
                        <td className="p-2 font-data text-xs text-gray-500 dark:text-gray-400">
                          {detalle.cuentaCodigo}
                        </td>
                        <td className={`p-2 text-gray-700 dark:text-gray-300 ${detalle.haber > 0 ? 'pl-8' : ''}`}>
                          {detalle.cuentaNombre}
                        </td>
                        <td className="p-2 text-right font-data font-medium text-gray-900 dark:text-gray-100">
                          {detalle.debe > 0 ? formatCurrency(detalle.debe) : ''}
                        </td>
                        <td className="p-2 text-right font-data font-medium text-gray-900 dark:text-gray-100">
                          {detalle.haber > 0 ? formatCurrency(detalle.haber) : ''}
                        </td>
                      </tr>
                    ))}
                  </React.Fragment>
                ))
              )}
            </tbody>

            {asientosOrdenados.length > 0 && (
              <tfoot className="sticky bottom-0 bg-gray-100 dark:bg-gray-800 font-semibold border-t-2">
                <tr className="bg-gray-100 dark:bg-gray-800 border-t-2 border-gray-300 dark:border-gray-600 font-bold text-gray-900 dark:text-gray-100">
                  <td colSpan={4} className="p-4 text-right uppercase text-sm">
                    Total Período:
                  </td>
                  <td className="p-4 text-right font-data border-l border-gray-300 dark:border-gray-600">
                    {formatCurrency(totalDebePeriodo)}
                  </td>
                  <td className="p-4 text-right font-data border-l border-gray-300 dark:border-gray-600">
                    {formatCurrency(totalHaberPeriodo)}
                  </td>
                </tr>
                {totalDebePeriodo !== totalHaberPeriodo && (
                  <tr>
                    <td colSpan={6} className="p-2 bg-red-100 dark:bg-red-950/50 text-red-700 dark:text-red-400 text-center text-xs font-bold">
                      ¡ADVERTENCIA! El Debe y Haber total no cuadran. Revise los asientos descuadrados.
                    </td>
                  </tr>
                )}
              </tfoot>
            )}
          </table>
        </div>
      </div>
    </div>
  );
}
