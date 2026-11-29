import React, { useState, useEffect, useMemo } from 'react';
import {
  Upload,
  Download,
  Check,
  X,
  AlertCircle,
  RefreshCw,
  FileSpreadsheet,
  Search,
  Calendar,
} from 'lucide-react';
import { Card, Button } from '../components/ui/Cards';
import { formatCurrency, formatDate } from '../utils/calculos';
import {
  ConciliacionService,
  TransaccionBancaria,
  TransaccionContable,
  ResultadoConciliacion,
} from '../services/conciliacion';
import { useApp } from '../context/AppContext';
import { useTesoreriaStore } from '../stores';
import { cuentasDeEfectivo } from '../utils/cuentasEfectivo';

export default function ConciliacionBancaria() {
  const { state: appState, showToast } = useApp();
  const tesoreria = useTesoreriaStore();

  const [transaccionesBancarias, setTransaccionesBancarias] = useState<TransaccionBancaria[]>([]);

  const [transaccionesContables, setTransaccionesContables] = useState<TransaccionContable[]>([]);
  const [resultado, setResultado] = useState<ResultadoConciliacion | null>(null);

  // Manual Match State
  const [bancariaSeleccionada, setBancariaSeleccionada] = useState<string | null>(null);
  const [contableSeleccionada, setContableSeleccionada] = useState<string | null>(null);
  const [hoveredMatchId, setHoveredMatchId] = useState<string | null>(null);

  // Search/Filters
  const [filtroBancaria, setFiltroBancaria] = useState('');
  const [filtroContable, setFiltroContable] = useState('');

  const { cargar: cargarTesoreria } = tesoreria;
  useEffect(() => { cargarTesoreria(); }, [cargarTesoreria]);

  const cuentasBanco = useMemo(() => cuentasDeEfectivo(appState.cuentas), [appState.cuentas]);
  const [cuentaElegida, setCuentaElegida] = useState('');
  // Al importar una cartola, ella manda sobre los movimientos de tesorería.
  const [cartola, setCartola] = useState<TransaccionBancaria[] | null>(null);

  useEffect(() => {
    const bancarias: TransaccionBancaria[] = cartola ?? tesoreria.flujoCaja
      .filter(f => f.estado === 'realizado')
      .sort((a, b) => a.fecha.localeCompare(b.fecha))
      .map((f, i) => ({
        id: `b_${i}`,
        fecha: f.fecha,
        descripcion: f.descripcion,
        tipo: f.tipo === 'entrada' ? 'credito' : 'debito',
        monto: f.monto,
        referencia: f.categoria,
        conciliada: false,
      }));

    const codigos = new Set(cuentaElegida ? [cuentaElegida] : cuentasBanco.map(c => c.codigo));
    const contables: TransaccionContable[] = [];
    appState.asientos
      .filter(a => a.estado === 'contabilizado')
      .sort((a, b) => a.fecha.localeCompare(b.fecha))
      .forEach((a, i) => {
        a.detalles?.forEach((det, j) => {
          if (codigos.has(det.cuentaCodigo)) {
            contables.push({
              id: `c_${i}_${j}`,
              fecha: a.fecha,
              glosa: a.glosa,
              monto: det.debe || det.haber,
              cuentaBanco: det.cuentaCodigo,
              tipo: det.debe > 0 ? 'credito' : 'debito',
              conciliada: false,
            });
          }
        });
      });

    setTransaccionesBancarias(bancarias);
    setTransaccionesContables(contables);
    setResultado(null);
    setBancariaSeleccionada(null);
    setContableSeleccionada(null);
  }, [appState.asientos, tesoreria.flujoCaja, cartola, cuentaElegida, cuentasBanco]);

  const ejecutarConciliacion = () => {
    const res = ConciliacionService.conciliarPorReferencia(
      transaccionesBancarias,
      transaccionesContables
    );
    setResultado(res);
    setTransaccionesBancarias([...transaccionesBancarias]);
    setTransaccionesContables([...transaccionesContables]);
    setBancariaSeleccionada(null);
    setContableSeleccionada(null);
    showToast('success', 'Conciliación Automática', `Conciliación ejecutada. ${res.partidasConciliadas.length} transacciones conciliadas en total.`);
  };

  const saldoBanco = transaccionesBancarias.reduce((sum, t) => t.tipo === 'credito' ? sum + t.monto : sum - t.monto, 0);
  const saldoContable = transaccionesContables.reduce((sum, t) => t.tipo === 'credito' ? sum + t.monto : sum - t.monto, 0);

  const handleImportarCSV = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const contenido = event.target?.result as string;
      const transacciones = ConciliacionService.importarCSV(contenido);
      setCartola(transacciones);
      showToast('success', 'Archivo Importado', `Se cargaron ${transacciones.length} transacciones desde la cartola bancaria.`);
    };
    reader.readAsText(file);
  };

  const handleExportarReporte = () => {
    if (!resultado) { showToast('warning', 'Sin Reporte', 'Ejecute la conciliación primero'); return; }
    const elegida = cuentasBanco.find(c => c.codigo === cuentaElegida);
    const nombreCuenta = elegida ? `${elegida.codigo} ${elegida.nombre}` : 'Todas las cuentas de caja y banco';
    const html = ConciliacionService.generarReporteConciliacion(resultado, nombreCuenta, saldoBanco, saldoContable, new Date().toLocaleDateString('es-CL'));
    const blob = new Blob([html], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'conciliacion_bancaria.html';
    a.click();
    URL.revokeObjectURL(url);
  };

  const conciliarManual = () => {
    if (!bancariaSeleccionada || !contableSeleccionada) return;

    const tbIndex = transaccionesBancarias.findIndex(x => x.id === bancariaSeleccionada);
    const tcIndex = transaccionesContables.findIndex(x => x.id === contableSeleccionada);

    if (tbIndex !== -1 && tcIndex !== -1) {
      const tb = { ...transaccionesBancarias[tbIndex], conciliada: true, transaccionId: transaccionesContables[tcIndex].id };
      const tc = { ...transaccionesContables[tcIndex], conciliada: true, transaccionBancariaId: transaccionesBancarias[tbIndex].id };

      const nuevasB = [...transaccionesBancarias];
      nuevasB[tbIndex] = tb;
      
      const nuevasC = [...transaccionesContables];
      nuevasC[tcIndex] = tc;

      setTransaccionesBancarias(nuevasB);
      setTransaccionesContables(nuevasC);

      const conciliadas = resultado ? [...resultado.partidasConciliadas] : [];
      const filteredConciliadas = conciliadas.filter(
        p => p.transaccionBancaria.id !== tb.id && p.transaccionContable.id !== tc.id
      );
      
      filteredConciliadas.push({
        transaccionBancaria: tb,
        transaccionContable: tc,
        fechaConciliacion: new Date().toISOString()
      });

      const pendB = nuevasB.filter(x => !x.conciliada);
      const pendC = nuevasC.filter(x => !x.conciliada);
      const totalC = filteredConciliadas.reduce((sum, p) => sum + p.transaccionBancaria.monto, 0);

      setResultado({
        partidasConciliadas: filteredConciliadas,
        transaccionesBancariasPendientes: pendB,
        transaccionesContablesPendientes: pendC,
        totalConciliado: totalC,
        totalDiferencias: 0,
        mensaje: `Conciliación manual exitosa entre "${tb.descripcion}" y "${tc.glosa}".`
      });

      setBancariaSeleccionada(null);
      setContableSeleccionada(null);
      showToast('success', 'Manual Match', 'Transacciones conciliadas manualmente.');
    }
  };

  const desconciliarTransacciones = (tbId: string, tcId: string) => {
    const tbIndex = transaccionesBancarias.findIndex(x => x.id === tbId);
    const tcIndex = transaccionesContables.findIndex(x => x.id === tcId);

    if (tbIndex !== -1 && tcIndex !== -1) {
      const tb = { ...transaccionesBancarias[tbIndex], conciliada: false, transaccionId: undefined };
      const tc = { ...transaccionesContables[tcIndex], conciliada: false, transaccionBancariaId: undefined };

      const nuevasB = [...transaccionesBancarias];
      nuevasB[tbIndex] = tb;

      const nuevasC = [...transaccionesContables];
      nuevasC[tcIndex] = tc;

      setTransaccionesBancarias(nuevasB);
      setTransaccionesContables(nuevasC);

      if (resultado) {
        const conciliadas = resultado.partidasConciliadas.filter(
          p => p.transaccionBancaria.id !== tbId || p.transaccionContable.id !== tcId
        );
        const pendB = nuevasB.filter(x => !x.conciliada);
        const pendC = nuevasC.filter(x => !x.conciliada);
        const totalC = conciliadas.reduce((sum, p) => sum + p.transaccionBancaria.monto, 0);

        setResultado({
          partidasConciliadas: conciliadas,
          transaccionesBancariasPendientes: pendB,
          transaccionesContablesPendientes: pendC,
          totalConciliado: totalC,
          totalDiferencias: 0,
          mensaje: 'Transacciones desconciliadas.'
        });
      }
      showToast('info', 'Desconciliar', 'Se deshizo la conciliación.');
    }
  };

  const bancariasFiltradas = transaccionesBancarias.filter(
    tb => 
      tb.descripcion.toLowerCase().includes(filtroBancaria.toLowerCase()) ||
      tb.fecha.includes(filtroBancaria) ||
      tb.monto.toString().includes(filtroBancaria)
  );

  const contablesFiltradas = transaccionesContables.filter(
    tc => 
      tc.glosa.toLowerCase().includes(filtroContable.toLowerCase()) ||
      tc.fecha.includes(filtroContable) ||
      tc.monto.toString().includes(filtroContable)
  );

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Conciliación Bancaria</h1>
          <p className="text-sm text-gray-500 mt-1">Conciliación manual y automática de transacciones</p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => { const input = document.createElement('input'); input.type = 'file'; input.accept = '.csv'; input.onchange = (event) => handleImportarCSV(event as unknown as React.ChangeEvent<HTMLInputElement>); input.click(); }} icon={<Upload size={18} />}>
            Importar CSV Cartola
          </Button>
          <Button onClick={ejecutarConciliacion} icon={<RefreshCw size={18} />}>
            Ejecutar Conciliación
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <label className="text-sm font-medium text-gray-700 dark:text-gray-300">
          Cuenta contable a conciliar
          <select value={cuentaElegida} onChange={e => setCuentaElegida(e.target.value)} className="mt-1 block rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm dark:border-gray-700 dark:bg-gray-900">
            <option value="">Todas las de caja y banco ({cuentasBanco.length})</option>
            {cuentasBanco.map(c => <option key={c.id} value={c.codigo}>{c.codigo} — {c.nombre}</option>)}
          </select>
        </label>
        <p className="text-xs text-gray-500">
          {cartola ? `Banco: cartola importada (${cartola.length} movimientos).` : 'Banco: movimientos realizados de Tesorería. Importa la cartola para usar los del banco.'}
          {' '}Las marcas de conciliación no se guardan al salir de esta pantalla: exporta el reporte.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className="bg-blue-50 border-blue-200">
          <div className="text-xs text-blue-700 font-medium">Saldo Banco (Cartola)</div>
          <div className="text-2xl font-bold text-blue-900">{formatCurrency(saldoBanco)}</div>
        </Card>
        <Card className="bg-purple-50 border-purple-200">
          <div className="text-xs text-purple-700 font-medium">Saldo Contable (Ledger)</div>
          <div className="text-2xl font-bold text-purple-900">{formatCurrency(saldoContable)}</div>
        </Card>
        <Card className="bg-emerald-50 border-emerald-200">
          <div className="text-xs text-emerald-700 font-medium">Diferencia</div>
          <div className="text-2xl font-bold text-emerald-900">{formatCurrency(Math.abs(saldoBanco - saldoContable))}</div>
        </Card>
        <Card className="bg-amber-50 border-amber-200">
          <div className="text-xs text-amber-700 font-medium">{resultado ? 'Partidas Conciliadas' : 'Sin Conciliar'}</div>
          <div className="text-2xl font-bold text-amber-900">{resultado ? resultado.partidasConciliadas.length : '-'}</div>
        </Card>
      </div>

      {bancariaSeleccionada && contableSeleccionada && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-sm">
          <div className="text-xs text-gray-700">
            <span className="font-bold text-amber-800 block text-xs uppercase mb-1">Propuesta de Conciliación Manual:</span>
            <div className="space-y-0.5">
              <p><strong>Cartola:</strong> {transaccionesBancarias.find(x => x.id === bancariaSeleccionada)?.descripcion} ({formatCurrency(transaccionesBancarias.find(x => x.id === bancariaSeleccionada)?.monto || 0)})</p>
              <p><strong>Libro Diario:</strong> {transaccionesContables.find(x => x.id === contableSeleccionada)?.glosa} ({formatCurrency(transaccionesContables.find(x => x.id === contableSeleccionada)?.monto || 0)})</p>
            </div>
          </div>
          <div className="flex gap-2">
            <button onClick={() => { setBancariaSeleccionada(null); setContableSeleccionada(null); }} className="px-3 py-1.5 bg-gray-200 text-gray-700 text-xs font-semibold rounded-lg hover:bg-gray-300 transition-colors">
              Cancelar
            </button>
            <button onClick={conciliarManual} className="px-3 py-1.5 bg-primary text-white text-xs font-semibold rounded-lg hover:bg-primary/90 transition-colors">
              Conciliar Manual
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* PANEL IZQUIERDO: Cartola Bancaria */}
        <Card 
          title={
            <div className="flex items-center justify-between">
              <span>Cartola Bancaria (Banco)</span>
              <span className="text-xs font-semibold bg-blue-100 text-blue-800 px-2 py-0.5 rounded-full">
                {bancariasFiltradas.length} ítems
              </span>
            </div>
          }
        >
          <div className="mb-4">
            <div className="relative">
              <Search className="absolute left-3 top-2.5 text-gray-400" size={16} />
              <input 
                type="text" 
                placeholder="Buscar en Cartola (fecha, monto, descripción)..." 
                value={filtroBancaria}
                onChange={(e) => setFiltroBancaria(e.target.value)}
                className="w-full pl-10 pr-4 py-2 border rounded-lg text-sm bg-gray-50 focus:ring-2 focus:ring-primary/20"
              />
            </div>
          </div>
          
          <div className="space-y-2 max-h-[500px] overflow-y-auto pr-1 custom-scrollbar">
            {bancariasFiltradas.length === 0 ? (
              <p className="text-center text-xs text-gray-500 py-10">No hay movimientos bancarios.</p>
            ) : (
              bancariasFiltradas.map((tb) => {
                const isSelected = bancariaSeleccionada === tb.id;
                const isHovered = hoveredMatchId === tb.id || (tb.conciliada && hoveredMatchId === tb.transaccionId);
                return (
                  <div
                    key={tb.id}
                    onMouseEnter={() => tb.conciliada && setHoveredMatchId(tb.transaccionId || null)}
                    onMouseLeave={() => setHoveredMatchId(null)}
                    onClick={() => !tb.conciliada && setBancariaSeleccionada(isSelected ? null : tb.id)}
                    className={`p-3 rounded-lg border text-xs transition-all duration-150 cursor-pointer select-none
                      ${tb.conciliada 
                        ? isHovered 
                          ? 'bg-emerald-100 border-emerald-400 shadow-sm animate-pulse' 
                          : 'bg-emerald-50 border-emerald-200' 
                        : isSelected
                          ? 'border-primary ring-2 ring-primary/25 bg-blue-50/30'
                          : 'border-gray-200 hover:border-gray-300 hover:bg-gray-50'
                      }`}
                  >
                    <div className="flex justify-between items-start">
                      <span className="font-semibold text-gray-800">{tb.descripcion}</span>
                      <span className={`font-bold ${tb.tipo === 'credito' ? 'text-emerald-700' : 'text-red-700'}`}>
                        {tb.tipo === 'credito' ? '+' : '-'}{formatCurrency(tb.monto)}
                      </span>
                    </div>
                    
                    <div className="flex justify-between items-center mt-2 text-[10px] text-gray-500">
                      <span className="flex items-center gap-1">
                        <Calendar size={10} /> {formatDate(tb.fecha)}
                      </span>
                      
                      {tb.conciliada ? (
                        <div className="flex items-center gap-1.5">
                          <span className="bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded font-bold flex items-center gap-0.5">
                            <Check size={8} /> Conciliado
                          </span>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              if (tb.transaccionId) desconciliarTransacciones(tb.id, tb.transaccionId);
                            }}
                            className="text-red-500 hover:text-red-700 font-semibold underline p-0.5 rounded"
                            title="Deshacer conciliación"
                          >
                            Deshacer
                          </button>
                        </div>
                      ) : (
                        <span className="bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded font-bold">
                          Pendiente
                        </span>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </Card>

        {/* PANEL DERECHO: Contabilidad */}
        <Card 
          title={
            <div className="flex items-center justify-between">
              <span>Libro Diario (Contabilidad Banco)</span>
              <span className="text-xs font-semibold bg-purple-100 text-purple-800 px-2 py-0.5 rounded-full">
                {contablesFiltradas.length} ítems
              </span>
            </div>
          }
        >
          <div className="mb-4">
            <div className="relative">
              <Search className="absolute left-3 top-2.5 text-gray-400" size={16} />
              <input 
                type="text" 
                placeholder="Buscar en Libro (fecha, monto, glosa)..." 
                value={filtroContable}
                onChange={(e) => setFiltroContable(e.target.value)}
                className="w-full pl-10 pr-4 py-2 border rounded-lg text-sm bg-gray-50 focus:ring-2 focus:ring-primary/20"
              />
            </div>
          </div>
          
          <div className="space-y-2 max-h-[500px] overflow-y-auto pr-1 custom-scrollbar">
            {contablesFiltradas.length === 0 ? (
              <p className="text-center text-xs text-gray-500 py-10">No hay movimientos contables.</p>
            ) : (
              contablesFiltradas.map((tc) => {
                const isSelected = contableSeleccionada === tc.id;
                const isHovered = hoveredMatchId === tc.id || (tc.conciliada && hoveredMatchId === tc.transaccionBancariaId);
                return (
                  <div
                    key={tc.id}
                    onMouseEnter={() => tc.conciliada && setHoveredMatchId(tc.transaccionBancariaId || null)}
                    onMouseLeave={() => setHoveredMatchId(null)}
                    onClick={() => !tc.conciliada && setContableSeleccionada(isSelected ? null : tc.id)}
                    className={`p-3 rounded-lg border text-xs transition-all duration-150 cursor-pointer select-none
                      ${tc.conciliada 
                        ? isHovered 
                          ? 'bg-emerald-100 border-emerald-400 shadow-sm animate-pulse' 
                          : 'bg-emerald-50 border-emerald-200' 
                        : isSelected
                          ? 'border-primary ring-2 ring-primary/25 bg-blue-50/30'
                          : 'border-gray-200 hover:border-gray-300 hover:bg-gray-50'
                      }`}
                  >
                    <div className="flex justify-between items-start">
                      <span className="font-semibold text-gray-800">{tc.glosa}</span>
                      <span className={`font-bold ${tc.tipo === 'credito' ? 'text-emerald-700' : 'text-red-700'}`}>
                        {tc.tipo === 'credito' ? '+' : '-'}{formatCurrency(tc.monto)}
                      </span>
                    </div>
                    
                    <div className="flex justify-between items-center mt-2 text-[10px] text-gray-500">
                      <span className="flex items-center gap-1">
                        <Calendar size={10} /> {formatDate(tc.fecha)} (Cta: {tc.cuentaBanco})
                      </span>
                      
                      {tc.conciliada ? (
                        <div className="flex items-center gap-1.5">
                          <span className="bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded font-bold flex items-center gap-0.5">
                            <Check size={8} /> Conciliado
                          </span>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              if (tc.transaccionBancariaId) desconciliarTransacciones(tc.transaccionBancariaId, tc.id);
                            }}
                            className="text-red-500 hover:text-red-700 font-semibold underline p-0.5 rounded"
                            title="Deshacer conciliación"
                          >
                            Deshacer
                          </button>
                        </div>
                      ) : (
                        <span className="bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded font-bold">
                          Pendiente
                        </span>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </Card>
      </div>

      {resultado && (
        <Card title="Resultado de Conciliación">
          <div className="space-y-4">
            <div className="p-4 bg-blue-50 rounded-lg"><p className="text-sm text-blue-900">{resultado.mensaje}</p></div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-4 bg-emerald-50 rounded-lg border border-emerald-200">
                <div className="flex items-center gap-2"><Check size={18} className="text-emerald-600" /><span className="font-medium text-emerald-900">Conciliadas</span></div>
                <p className="text-2xl font-bold text-emerald-900 mt-2">{resultado.partidasConciliadas.length}</p>
                <p className="text-sm text-emerald-700">{formatCurrency(resultado.totalConciliado)}</p>
              </div>
              <div className="p-4 bg-amber-50 rounded-lg border border-amber-200">
                <div className="flex items-center gap-2"><AlertCircle size={18} className="text-amber-600" /><span className="font-medium text-amber-900">Pendientes Banco</span></div>
                <p className="text-2xl font-bold text-amber-900 mt-2">{resultado.transaccionesBancariasPendientes.length}</p>
              </div>
              <div className="p-4 bg-red-50 rounded-lg border border-red-200">
                <div className="flex items-center gap-2"><X size={18} className="text-red-600" /><span className="font-medium text-red-900">Pendientes Contable</span></div>
                <p className="text-2xl font-bold text-red-900 mt-2">{resultado.transaccionesContablesPendientes.length}</p>
              </div>
            </div>
            <div className="flex justify-end">
              <Button onClick={handleExportarReporte} icon={<Download size={18} />} variant="secondary">Exportar Reporte</Button>
            </div>
          </div>
        </Card>
      )}

      <Card title="Cómo usar la Conciliación Bancaria">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <h4 className="font-medium text-gray-900 mb-2 flex items-center gap-2"><FileSpreadsheet size={18} />Paso 1: Importar cartola bancaria</h4>
            <p className="text-sm text-gray-600">Haga clic en "Importar CSV Cartola" y seleccione el archivo CSV exportado desde su banca electrónica.</p>
          </div>
          <div>
            <h4 className="font-medium text-gray-900 mb-2 flex items-center gap-2"><RefreshCw size={18} />Paso 2: Conciliación automática</h4>
            <p className="text-sm text-gray-600">Presione "Ejecutar Conciliación" para asociar automáticamente registros con el mismo monto y fecha (+/- 3 días de tolerancia).</p>
          </div>
          <div>
            <h4 className="font-medium text-gray-900 mb-2 flex items-center gap-2"><Search size={18} />Paso 3: Conciliación manual</h4>
            <p className="text-sm text-gray-600">Seleccione un registro pendiente en la cartola (izquierda) y otro en el libro diario (derecha) y presione "Conciliar Manual".</p>
          </div>
          <div>
            <h4 className="font-medium text-gray-900 mb-2 flex items-center gap-2"><Download size={18} />Paso 4: Exportar reporte</h4>
            <p className="text-sm text-gray-600">Descargue el acta oficial de conciliación en formato HTML haciendo clic en "Exportar Reporte".</p>
          </div>
        </div>
      </Card>
    </div>
  );
}
