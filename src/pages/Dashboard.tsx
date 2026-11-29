import React, { useState, useMemo, useCallback, useEffect } from 'react';
import {
  TrendingUp,
  ShoppingCart,
  FileText,
  Settings,
  Maximize2,
  Minimize2,
  X,
  BarChart3,
  Activity,
  Calendar,
  Download,
  DollarSign,
  ArrowUp,
  ArrowDown,
} from 'lucide-react';
import { motion } from 'framer-motion';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  AreaChart,
  Area,
  BarChart,
  Bar,
} from 'recharts';
import { useNavigate } from 'react-router-dom';
import { KPICard, Card } from '../components/ui/Cards';
import { CalculadoraHonorarios } from '../components/ui/CalculadoraHonorarios';
import { useApp } from '../context/AppContext';
import { formatCurrency, generateId, getNombreMes } from '../utils/calculos';
import { useTesoreriaStore } from '../stores';
import { SIIService } from '../services/sii';
import { useIndicadores } from '../hooks/useIndicadores';
import { WidgetTareas, type Tarea } from '../components/dashboard/WidgetTareas';
import { WidgetCalendario } from '../components/dashboard/WidgetCalendario';
import { WidgetNotas, type NotaRapida } from '../components/dashboard/WidgetNotas';
import { WidgetPendientes } from '../components/dashboard/WidgetPendientes';
import { WidgetActividad } from '../components/dashboard/WidgetActividad';
import { CHART_PALETTE } from '../utils/chartPalette';
import { anioMesDe } from '../utils/periodo';
import { proximosVencimientos } from '../utils/panelInicio';

// Tipos para widgets configurables
interface WidgetConfig {
  id: string;
  type: 'kpi' | 'chart' | 'alerts' | 'activity' | 'calculator' | 'tasks' | 'calendar' | 'notes';
  title: string;
  visible: boolean;
  order: number;
  size?: 'small' | 'medium' | 'large';
}

const defaultWidgets: WidgetConfig[] = [
  { id: 'kpis', type: 'kpi', title: 'Indicadores Clave', visible: true, order: 0, size: 'large' },
  { id: 'alerts', type: 'alerts', title: 'Pendientes de la empresa', visible: true, order: 1, size: 'large' },
  { id: 'tasks', type: 'tasks', title: 'Mis tareas', visible: true, order: 2, size: 'medium' },
  { id: 'calendar', type: 'calendar', title: 'Próximos vencimientos', visible: true, order: 3, size: 'medium' },
  { id: 'notes', type: 'notes', title: 'Notas rápidas', visible: true, order: 4, size: 'small' },
  { id: 'chart-line', type: 'chart', title: 'Evolución mensual', visible: true, order: 5, size: 'large' },
  { id: 'chart-pie', type: 'chart', title: 'Distribución de gastos', visible: true, order: 6, size: 'medium' },
  { id: 'chart-area', type: 'chart', title: 'Proyección de flujo de caja', visible: true, order: 7, size: 'medium' },
  { id: 'chart-bar', type: 'chart', title: 'Comparativo trimestral', visible: false, order: 8, size: 'medium' },
  { id: 'activity', type: 'activity', title: 'Actividad Reciente', visible: true, order: 9, size: 'medium' },
  { id: 'calculadora', type: 'calculator', title: 'Calculadora de Honorarios', visible: false, order: 99, size: 'medium' },
];

// Notas y tareas que se precargaban como ejemplo: se quitan de lo ya guardado.
const EJEMPLOS = new Set(['1|Revisar borrador F29', '2|Revisar documentos pendientes', '3|Revisar libro de ventas', '1|Revisar cotizacion AFP Capital', '2|LLamar a contador por tema F29']);

function sinEjemplos<T extends { id: string }>(clave: string, texto: (x: T) => string): T[] {
  try {
    const guardado = JSON.parse(localStorage.getItem(clave) || '[]') as T[];
    return guardado.filter((x) => !EJEMPLOS.has(`${x.id}|${texto(x)}`));
  } catch {
    return [];
  }
}

const BOTON_WIDGET = 'flex h-8 w-8 items-center justify-center rounded text-gray-500 transition-colors hover:bg-gray-200 dark:text-gray-400 dark:hover:bg-gray-700';

// Componente de widget redimensionable
const DraggableWidget = React.memo(function DraggableWidget({
  widget,
  onRemove,
  onMove,
  isFirst,
  isLast,
  children,
}: {
  widget: WidgetConfig;
  onRemove: (id: string) => void;
  onMove?: (direction: 'up' | 'down') => void;
  isFirst?: boolean;
  isLast?: boolean;
  children: React.ReactNode;
}) {
  const [isExpanded, setIsExpanded] = useState(false);

  return (
    <div
      className={`card-modern overflow-hidden transition-all duration-300 ${
        isExpanded ? 'ring-2 ring-primary' : ''
      }`}
    >
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-800/30">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold text-gray-800 dark:text-gray-200">{widget.title}</h3>
        </div>
        <div className="flex items-center gap-0.5">
          {!isFirst && (
            <button type="button" onClick={() => onMove?.('up')} className={BOTON_WIDGET} title="Mover hacia arriba" aria-label={`Subir ${widget.title}`}>
              <ArrowUp size={14} />
            </button>
          )}
          {!isLast && (
            <button type="button" onClick={() => onMove?.('down')} className={BOTON_WIDGET} title="Mover hacia abajo" aria-label={`Bajar ${widget.title}`}>
              <ArrowDown size={14} />
            </button>
          )}
          <button type="button" onClick={() => setIsExpanded(!isExpanded)} className={BOTON_WIDGET} title={isExpanded ? 'Minimizar' : 'Maximizar'} aria-label={`${isExpanded ? 'Minimizar' : 'Maximizar'} ${widget.title}`}>
            {isExpanded ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          </button>
          <button type="button" onClick={() => onRemove(widget.id)} className={BOTON_WIDGET} title="Ocultar" aria-label={`Ocultar ${widget.title}`}>
            <X size={14} />
          </button>
        </div>
      </div>
      <div className={`p-4 ${isExpanded ? 'h-[500px]' : ''}`}>{children}</div>
    </div>
  );
});

export default function Dashboard() {
  const navigate = useNavigate();
  const { state, showToast } = useApp();
  // Una cuenta es gasto por su tipo (vale para cualquier plan de cuentas); si el
  // código no está en el plan cargado, se asume el plan estándar (grupo 5).
  const tipoPorCodigo = useMemo(() => new Map(state.cuentas.map(c => [c.codigo, c.tipo])), [state.cuentas]);
  const esCuentaGasto = useCallback((codigo?: string) => {
    if (!codigo) return false;
    const tipo = tipoPorCodigo.get(codigo);
    return tipo ? tipo === 'gasto' : codigo.startsWith('5');
  }, [tipoPorCodigo]);
  const hoyDashboard = new Date();
  const [periodoDashboard, setPeriodoDashboard] = useState(`${hoyDashboard.getFullYear()}-${String(hoyDashboard.getMonth() + 1).padStart(2, '0')}`);
  const [anioDashboard, mesDashboard] = periodoDashboard.split('-').map(Number);
  const periodoActual = getNombreMes(mesDashboard);
  const periodoAnterior = new Date(anioDashboard, mesDashboard - 2, 1);
  const periodoAnteriorKey = `${periodoAnterior.getFullYear()}-${String(periodoAnterior.getMonth() + 1).padStart(2, '0')}`;
  const { indicadores, loading: loadingIndicadores } = useIndicadores();

  const [tareas, setTareas] = useState<Tarea[]>(() => sinEjemplos<Tarea>('dashboard_tareas', t => t.titulo));
  const [notas, setNotas] = useState<NotaRapida[]>(() => sinEjemplos<NotaRapida>('dashboard_notas', n => n.contenido));

  const [newTarea, setNewTarea] = useState('');
  const [newNota, setNewNota] = useState('');
  const [notaColor, setNotaColor] = useState('#fef3c7');
  const [showTareaForm, setShowTareaForm] = useState(false);

  useEffect(() => { localStorage.setItem('dashboard_tareas', JSON.stringify(tareas)); }, [tareas]);
  useEffect(() => { localStorage.setItem('dashboard_notas', JSON.stringify(notas)); }, [notas]);

  const toggleTarea = useCallback((id: string) => {
    setTareas(prev => prev.map(t => t.id === id ? { ...t, completada: !t.completada } : t));
  }, []);

  const deleteTarea = useCallback((id: string) => {
    setTareas(prev => prev.filter(t => t.id !== id));
  }, []);

  const addTarea = useCallback(() => {
    if (!newTarea.trim()) return;
    setTareas(prev => [...prev, {
      id: generateId(),
      titulo: newTarea,
      descripcion: '',
      prioridad: 'media',
      fechaVencimiento: '',
      completada: false,
    }]);
    setNewTarea('');
    setShowTareaForm(false);
  }, [newTarea]);

  const addNota = useCallback(() => {
    if (!newNota.trim()) return;
    setNotas(prev => [...prev, {
      id: generateId(),
      contenido: newNota,
      color: notaColor,
      fecha: new Date().toISOString(),
    }]);
    setNewNota('');
  }, [newNota, notaColor]);

  const deleteNota = useCallback((id: string) => {
    setNotas(prev => prev.filter(n => n.id !== id));
  }, []);

  const tareasActivas = useMemo(
    () => tareas.filter(t => !t.completada).sort((a, b) => a.prioridad === 'alta' ? -1 : 1),
    [tareas]
  );
  const vencimientosProximos = proximosVencimientos(new Date());

  // Estado para widgets configurables
  const [widgets, setWidgets] = useState<WidgetConfig[]>(() => {
    const saved = localStorage.getItem('dashboard_widgets');
    if (!saved) return defaultWidgets;
    // Se respeta orden y visibilidad; los nombres siempre son los vigentes.
    const guardados = JSON.parse(saved) as WidgetConfig[];
    return guardados.map(w => ({ ...w, title: defaultWidgets.find(x => x.id === w.id)?.title ?? w.title }));
  });
  const [showSettings, setShowSettings] = useState(false);

  // Guardar widgets en localStorage
  const saveWidgets = useCallback((newWidgets: WidgetConfig[]) => {
    setWidgets(newWidgets);
    localStorage.setItem('dashboard_widgets', JSON.stringify(newWidgets));
  }, []);

  const toggleWidget = useCallback((id: string) => {
    setWidgets(prev => {
      const updated = prev.map((w) => w.id === id ? { ...w, visible: !w.visible } : w);
      localStorage.setItem('dashboard_widgets', JSON.stringify(updated));
      return updated;
    });
  }, []);

  const resetWidgets = useCallback(() => {
    saveWidgets(defaultWidgets);
  }, [saveWidgets]);

  const moveWidget = useCallback((id: string, direction: 'up' | 'down') => {
    setWidgets(prev => {
      const visible = prev.filter(w => w.visible).sort((a, b) => a.order - b.order);
      const index = visible.findIndex(w => w.id === id);
      if (index === -1) return prev;
      
      const targetIndex = direction === 'up' ? index - 1 : index + 1;
      if (targetIndex < 0 || targetIndex >= visible.length) return prev;
      
      const current = visible[index];
      const target = visible[targetIndex];
      
      // Swap their order values
      const currentOrder = current.order;
      
      const updated = prev.map(w => {
        if (w.id === current.id) return { ...w, order: target.order };
        if (w.id === target.id) return { ...w, order: currentOrder };
        return w;
      });
      
      localStorage.setItem('dashboard_widgets', JSON.stringify(updated));
      return updated;
    });
  }, []);

  // Calcular métricas (memoizadas)
  const documentosPeriodo = useMemo(() => state.documentos.filter(d => {
    const fecha = String(d.fecha || '').slice(0, 7);
    return fecha === periodoDashboard && d.estado !== 'anulado';
  }), [state.documentos, periodoDashboard]);
  const esCompra = (d: typeof state.documentos[number]) => d.libro === 'compras' || d.tipo === 'factura_compra' || (d as typeof d & { tipoTransaccion?: string }).tipoTransaccion === 'compra';
  const signoDocumento = (d: typeof state.documentos[number]) => d.tipo === 'nota_credito' ? -1 : 1;
  const totalVentas = useMemo(() => documentosPeriodo.filter(d => !esCompra(d)).reduce((sum, d) => sum + signoDocumento(d) * (d.total || 0), 0), [documentosPeriodo]);
  const totalCompras = useMemo(() => documentosPeriodo.filter(esCompra).reduce((sum, d) => sum + signoDocumento(d) * (d.total || 0), 0), [documentosPeriodo]);
  const ivaNeto = useMemo(() => documentosPeriodo.reduce((sum, d) => sum + signoDocumento(d) * (esCompra(d) ? -(d.iva || 0) : (d.iva || 0)), 0), [documentosPeriodo]);
  const totalVentasAnterior = useMemo(() => state.documentos.filter(d => {
    const fecha = String(d.fecha || '').slice(0, 7);
    return fecha === periodoAnteriorKey && d.estado !== 'anulado' && !esCompra(d);
  }).reduce((sum, d) => sum + signoDocumento(d) * (d.total || 0), 0), [state.documentos, periodoAnteriorKey]);
  const variacionVentas = totalVentasAnterior === 0 ? undefined : Math.round(((totalVentas - totalVentasAnterior) / Math.abs(totalVentasAnterior)) * 1000) / 10;
  const asientosDelMes = useMemo(() => state.asientos.filter(a => String(a.fecha).slice(0, 7) === periodoDashboard && a.estado !== 'anulado'), [state.asientos, periodoDashboard]);

  // ========== DATOS COMPUTADOS DESDE EL ESTADO REAL ==========
  const datosMensuales = useMemo(() => {
    const meses = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];
    const agrupado: Record<number, { ventas: number; compras: number; gastos: number; iva: number; asientos: number }> = {};
    
    // Agrupar documentos por mes
    state.documentos.forEach(d => {
      const fecha = String(d.fecha || '');
      if (!fecha.startsWith(`${anioDashboard}-` ) || d.estado === 'anulado') return;
      const m = Number(fecha.slice(5, 7)) - 1;
      if (isNaN(m)) return;
      if (!agrupado[m]) agrupado[m] = { ventas: 0, compras: 0, gastos: 0, iva: 0, asientos: 0 };
      const total = d.total || 0;
      if (!esCompra(d)) {
        agrupado[m].ventas += signoDocumento(d) * total;
        agrupado[m].iva += signoDocumento(d) * (d.iva || 0);
      } else {
        agrupado[m].compras += signoDocumento(d) * total;
        agrupado[m].iva -= signoDocumento(d) * (d.iva || 0);
      }
    });

    // Agrupar asientos por mes (gastos = cuentas de tipo gasto)
    state.asientos.forEach(a => {
      const fecha = String(a.fecha);
      if (!fecha.startsWith(`${anioDashboard}-`) || a.estado === 'anulado') return;
      const m = Number(fecha.slice(5, 7)) - 1;
      if (isNaN(m)) return;
      if (!agrupado[m]) agrupado[m] = { ventas: 0, compras: 0, gastos: 0, iva: 0, asientos: 0 };
      agrupado[m].asientos += 1;
      a.detalles?.forEach(det => {
        if (esCuentaGasto(det.cuentaCodigo)) {
          agrupado[m].gastos += det.debe || 0;
        }
      });
    });

    return Array.from({ length: 12 }, (_, i) => ({
      mes: meses[i],
      ventas: agrupado[i]?.ventas || 0,
      compras: agrupado[i]?.compras || 0,
      gastos: agrupado[i]?.gastos || 0,
      iva: agrupado[i]?.iva || 0,
      asientos: agrupado[i]?.asientos || 0,
    }));
  }, [state.documentos, state.asientos, anioDashboard, esCuentaGasto]);

  // Datos de distribución desde gastos reales
  const datosDistribucion = useMemo(() => {
    const gastosPorTipo: Record<string, number> = {};
    state.asientos.filter(a => a.estado !== 'anulado').forEach(a => {
      a.detalles?.forEach(det => {
        const cod = det.cuentaCodigo || '';
        if (esCuentaGasto(cod) && det.debe) {
          // Plan estándar (5-02-...) o plan propio con puntos (6.1 personal, 6.2 operación)
          const tipo = cod.startsWith('5-02-001') || cod.startsWith('6.1.') ? 'Sueldos'
            : cod.startsWith('5-02-003') ? 'Arriendos'
            : cod.startsWith('5-02-004') || cod.startsWith('6.2.') ? 'Servicios'
            : 'Otros';
          gastosPorTipo[tipo] = (gastosPorTipo[tipo] || 0) + det.debe;
        }
      });
    });

    const colores: Record<string, string> = {
      Sueldos: CHART_PALETTE.compras, Arriendos: CHART_PALETTE.gastos, Servicios: CHART_PALETTE.ventas,
      Otros: CHART_PALETTE.neutro,
    };

    const total = Object.values(gastosPorTipo).reduce((s, v) => s + v, 0);
    
    if (total === 0) {
      return [];
    }

    return Object.entries(gastosPorTipo).map(([nombre, valor]) => ({
      nombre,
      valor: Math.round((valor / total) * 100),
      color: colores[nombre] || CHART_PALETTE.neutro,
    }));
  }, [state.asientos, esCuentaGasto]);

  // Datos trimestrales
  const datosTrimestre = useMemo(() => {
    const trimestres = ['T1', 'T2', 'T3', 'T4'];
    return trimestres.map((mes, idx) => {
      const mesesTrim = [idx * 3, idx * 3 + 1, idx * 3 + 2];
      let ingreso = 0, gasto = 0;
      state.documentos.forEach(d => {
        const p = anioMesDe(d.fecha); // por texto: new Date() corre lo fechado el dia 1 al mes anterior
        if (p && p.anio === anioDashboard && mesesTrim.includes(p.mes - 1) && d.estado !== 'anulado') {
          const total = d.total || 0;
          if (!esCompra(d)) ingreso += signoDocumento(d) * total;
          else gasto += signoDocumento(d) * total;
        }
      });
      state.asientos.forEach(a => {
        const p = anioMesDe(a.fecha);
        if (p && p.anio === anioDashboard && mesesTrim.includes(p.mes - 1) && a.estado !== 'anulado') {
          a.detalles?.forEach(det => {
            if (esCuentaGasto(det.cuentaCodigo)) gasto += det.debe || 0;
          });
        }
      });
      return {
        mes,
        ingreso: ingreso,
        gasto: gasto,
      };
    });
  }, [state.documentos, state.asientos, anioDashboard, esCuentaGasto]);

  // Proyeccion simple desde los movimientos registrados en Tesoreria.
  const { cargar: cargarTesoreria, proyectarFlujo, flujoCaja: movimientosCaja, saldoInicial: saldoCaja } = useTesoreriaStore();
  useEffect(() => { cargarTesoreria(); }, [cargarTesoreria]);
  const proyeccion = useMemo(() => proyectarFlujo(30).map((p, i) => ({
    dia: `Día ${(p as { dia?: number }).dia || (i + 1)}`,
    proyectado: p.saldo,
  })), [proyectarFlujo, movimientosCaja, saldoCaja]);
  const hayProyeccion = proyeccion.some(p => p.proyectado !== 0);

  // ========== ACTIVIDAD RECIENTE DESDE ESTADO REAL ==========
  const ultimosDocumentos = useMemo(
    () => [...state.documentos]
      .sort((a, b) => new Date(b.fecha || '').getTime() - new Date(a.fecha || '').getTime())
      .slice(0, 5),
    [state.documentos]
  );

  const ultimosAsientos = useMemo(
    () => [...state.asientos]
      .sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime())
      .slice(0, 5),
    [state.asientos]
  );

  // Renderizar contenido según tipo de widget
  const renderWidgetContent = (widget: WidgetConfig) => {
    switch (widget.type) {
      case 'calculator':
        return <CalculadoraHonorarios />;

      case 'tasks':
        return (
          <WidgetTareas
            tareasActivas={tareasActivas}
            showTareaForm={showTareaForm}
            setShowTareaForm={setShowTareaForm}
            newTarea={newTarea}
            setNewTarea={setNewTarea}
            addTarea={addTarea}
            toggleTarea={toggleTarea}
            deleteTarea={deleteTarea}
          />
        );

      case 'calendar':
        return <WidgetCalendario vencimientos={vencimientosProximos} />;

      case 'notes':
        return (
          <WidgetNotas
            notas={notas}
            notaColor={notaColor}
            setNotaColor={setNotaColor}
            newNota={newNota}
            setNewNota={setNewNota}
            addNota={addNota}
            deleteNota={deleteNota}
          />
        );
      case 'kpi': {
        // Las tarjetas usan únicamente datos reales del período seleccionado.
        const ventasSpark = datosMensuales.slice(-6).map(d => d.ventas);
        const comprasSpark = datosMensuales.slice(-6).map(d => d.compras);
        const asientosSpark = datosMensuales.slice(-6).map(d => d.asientos);
        const ivaSpark = datosMensuales.slice(-6).map(d => d.iva);
        return (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <KPICard
              title="Ventas del Mes"
              value={formatCurrency(totalVentas)}
              subtitle="Facturas emitidas"
              icon={TrendingUp}
              trend={variacionVentas === undefined ? undefined : { value: variacionVentas, label: 'vs mes anterior' }}
              variant="success"
              animateValue
              sparklineData={ventasSpark}
            />
            <KPICard
              title="Compras del Mes"
              value={formatCurrency(totalCompras)}
              subtitle="Facturas de compra"
              icon={ShoppingCart}
              variant="default"
              animateValue
              sparklineData={comprasSpark}
            />
            <KPICard
              title="Asientos del Mes"
              value={String(asientosDelMes.length)}
              subtitle="Comprobantes registrados"
              icon={FileText}
              variant="warning"
              animateValue
              sparklineData={asientosSpark}
            />
            <KPICard
              title="IVA Neto del Mes"
              value={formatCurrency(ivaNeto)}
              subtitle="Débito fiscal menos crédito fiscal"
              icon={FileText}
              variant="danger"
              animateValue
              sparklineData={ivaSpark}
            />
          </div>
        );
      }

      case 'chart':
        if (widget.id === 'chart-line') {
          const tieneDatos = datosMensuales.some(d => d.ventas > 0 || d.compras > 0 || d.gastos > 0);
          if (!tieneDatos) {
            return (
              <div className="h-64 flex items-center justify-center text-gray-500">
                <div className="text-center">
                  <BarChart3 size={40} className="mx-auto mb-3 text-gray-300" />
                  <p className="text-sm">Registra facturas o comprobantes para ver el gráfico</p>
                </div>
              </div>
            );
          }
          return (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={datosMensuales}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                  <XAxis dataKey="mes" stroke="#6B7280" fontSize={12} />
                  <YAxis
                    stroke="#6B7280"
                    fontSize={12}
                    tickFormatter={(value) => `$${(value / 1000000).toFixed(1)}M`}
                  />
                  <Tooltip
                    formatter={(value: number) => [formatCurrency(value), '']}
                    contentStyle={{
                      backgroundColor: 'hsl(var(--card))',
                      border: '1px solid hsl(var(--border))',
                      borderRadius: '8px',
                      boxShadow: '0 4px 6px -1px rgba(0,0,0,0.1)',
                    }}
                    itemStyle={{ color: 'hsl(var(--foreground))' }}
                    labelStyle={{ color: 'hsl(var(--foreground))', fontWeight: 600 }}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} iconType="circle" iconSize={8} />
                  <Line type="monotone" dataKey="ventas" stroke={CHART_PALETTE.ventas} strokeWidth={2} dot={{ fill: CHART_PALETTE.ventas }} name="Ventas" />
                  <Line type="monotone" dataKey="compras" stroke={CHART_PALETTE.compras} strokeWidth={2} dot={{ fill: CHART_PALETTE.compras }} name="Compras" />
                  <Line type="monotone" dataKey="gastos" stroke={CHART_PALETTE.gastos} strokeWidth={2} dot={{ fill: CHART_PALETTE.gastos }} name="Gastos" />
                </LineChart>
              </ResponsiveContainer>
            </div>
          );
        }

        if (widget.id === 'chart-pie') {
          if (datosDistribucion.length === 0) {
            return (
              <div className="h-48 flex items-center justify-center text-gray-500">
                <div className="text-center">
                  <BarChart3 size={32} className="mx-auto mb-2 text-gray-300" />
                  <p className="text-xs">Sin datos de gastos</p>
                </div>
              </div>
            );
          }
          return (
            <div>
              <ResponsiveContainer width="100%" height={160}>
                <PieChart>
                  <Pie
                    data={datosDistribucion}
                    cx="50%"
                    cy="50%"
                    innerRadius={40}
                    outerRadius={70}
                    paddingAngle={2}
                    dataKey="valor"
                  >
                    {datosDistribucion.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value: number) => [`${value}%`, '']} />
                </PieChart>
              </ResponsiveContainer>
              <div className="grid grid-cols-2 gap-2 mt-2">
                {datosDistribucion.map((item) => (
                  <div key={item.nombre} className="flex items-center gap-2">
                    <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                    <span className="text-xs text-gray-600">{item.nombre}</span>
                  </div>
                ))}
              </div>
            </div>
          );
        }

        if (widget.id === 'chart-area') {
          if (!hayProyeccion) {
            return (
              <div className="flex h-64 flex-col items-center justify-center gap-3 text-center text-gray-500">
                <BarChart3 size={32} className="text-gray-300" />
                <p className="text-sm">Aún no hay movimientos para proyectar.</p>
                <button type="button" onClick={() => navigate('/tesoreria')} className="min-h-[32px] text-sm font-semibold text-primary hover:underline dark:text-blue-300">Registrar en Tesorería</button>
              </div>
            );
          }
          return (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={proyeccion}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                  <XAxis dataKey="dia" stroke="#6B7280" fontSize={10} />
                  <YAxis
                    stroke="#6B7280"
                    fontSize={10}
                    tickFormatter={(value) => `$${(value / 1000000).toFixed(1)}M`}
                  />
                  <Tooltip
                    formatter={(value: number) => [formatCurrency(value), '']}
                    contentStyle={{
                      backgroundColor: 'hsl(var(--card))',
                      border: '1px solid hsl(var(--border))',
                      borderRadius: '8px',
                    }}
                    itemStyle={{ color: 'hsl(var(--foreground))' }}
                    labelStyle={{ color: 'hsl(var(--foreground))', fontWeight: 600 }}
                  />
                  <Legend wrapperStyle={{ fontSize: 11 }} iconType="circle" iconSize={8} />
                  <Area
                    type="monotone"
                    dataKey="proyectado"
                    stroke={CHART_PALETTE.proyectado}
                    fill={`${CHART_PALETTE.proyectado}20`}
                    strokeWidth={2}
                    name="Proyectado"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          );
        }

        if (widget.id === 'chart-bar') {
          const tieneDatosTrim = datosTrimestre.some(d => d.ingreso > 0 || d.gasto > 0);
          if (!tieneDatosTrim) {
            return (
              <div className="h-64 flex items-center justify-center text-gray-500">
                <div className="text-center">
                  <BarChart3 size={32} className="mx-auto mb-2 text-gray-300" />
                  <p className="text-xs">Sin datos trimestrales</p>
                </div>
              </div>
            );
          }
          return (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={datosTrimestre}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                  <XAxis dataKey="mes" stroke="#6B7280" fontSize={12} />
                  <YAxis
                    stroke="#6B7280"
                    fontSize={10}
                    tickFormatter={(value) => `$${(value / 1000000).toFixed(0)}M`}
                  />
                  <Tooltip
                    formatter={(value: number) => [formatCurrency(value), '']}
                    contentStyle={{
                      backgroundColor: 'hsl(var(--card))',
                      border: '1px solid hsl(var(--border))',
                      borderRadius: '8px',
                    }}
                    itemStyle={{ color: 'hsl(var(--foreground))' }}
                    labelStyle={{ color: 'hsl(var(--foreground))', fontWeight: 600 }}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} iconType="circle" iconSize={8} />
                  <Bar dataKey="ingreso" fill={CHART_PALETTE.ingresos} name="Ingresos" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="gasto" fill={CHART_PALETTE.gastos} name="Gastos" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          );
        }
        return null;

      case 'alerts':
        return <WidgetPendientes />;

      case 'activity':
        return (
          <WidgetActividad
            ultimosDocumentos={ultimosDocumentos}
            ultimosAsientos={ultimosAsientos}
            navigate={navigate}
          />
        );

      default:
        return null;
    }
  };

  // Widgets visibles ordenados.
  // Los KPIs van fijos en la fila superior (jerarquía visual), fuera del grid configurable.
  const kpiWidget = widgets.find((w) => w.type === 'kpi' && w.visible);
  const visibleWidgets = widgets.filter((w) => w.visible && w.type !== 'kpi').sort((a, b) => a.order - b.order);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="page-header mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100 tracking-tight">Dashboard</h1>
          <p className="page-header-subtitle">
            Resumen de {periodoActual} {anioDashboard}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => setShowSettings(!showSettings)}
            className={`btn-modern flex items-center gap-2 border ${
              showSettings
                ? 'bg-primary text-white border-primary'
                : 'border-gray-300 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800'
            }`}
          >
            <Settings size={16} />
            <span className="text-sm">Personalizar</span>
          </button>
          <label className="sr-only" htmlFor="dashboard-periodo">Período del dashboard</label>
          <select id="dashboard-periodo" className="input-modern min-w-44 px-3 py-2 text-sm" value={periodoDashboard} onChange={e => setPeriodoDashboard(e.target.value)}>
            {Array.from({ length: 12 }, (_, i) => {
              const value = `${anioDashboard}-${String(i + 1).padStart(2, '0')}`;
              return <option key={value} value={value}>{getNombreMes(i + 1)} {anioDashboard}</option>;
            })}
          </select>
        </div>
      </div>

      {/* Settings Panel */}
      {showSettings && (
        <Card title="Elegir qué mostrar">
          <div className="space-y-3">
            {widgets.map((widget) => (
              <div
                key={widget.id}
                className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-800/50 rounded-lg"
              >
                <div className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    checked={widget.visible}
                    onChange={() => toggleWidget(widget.id)}
                    className="w-4 h-4 rounded border-gray-300 text-primary focus:ring-primary"
                  />
                  <span className="text-sm text-gray-700">{widget.title}</span>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-4 flex justify-end">
            <button
              onClick={resetWidgets}
              className="px-4 py-2 text-sm text-gray-600 hover:text-gray-900 underline"
            >
              Restaurar valores predeterminados
            </button>
          </div>
        </Card>
      )}

      {/* Fila superior: KPIs principales (jerarquía visual) */}
      {kpiWidget && renderWidgetContent(kpiWidget)}

      {/* Widgets Grid - Bento Layout (widgets secundarios) */}
      <div className="bento-grid">
        {visibleWidgets.map((widget, index) => (
          <motion.div
            key={widget.id}
            layout
            transition={{ type: 'spring', stiffness: 300, damping: 28 }}
            className={widget.size === 'large' ? 'bento-span-2' : widget.size === 'medium' ? 'bento-span-1' : 'bento-span-1 lg:col-span-1'}
          >
            <DraggableWidget
              widget={widget}
              onRemove={(id) => toggleWidget(id)}
              onMove={(dir) => moveWidget(widget.id, dir)}
              isFirst={index === 0}
              isLast={index === visibleWidgets.length - 1}
            >
              {renderWidgetContent(widget)}
            </DraggableWidget>
          </motion.div>
        ))}
      </div>

      {/* Indicadores Económicos Reales */}
      <Card title="Indicadores Económicos (mindicador.cl)">
        {loadingIndicadores ? (
          <div className="flex justify-center items-center py-4 text-gray-500">
            <Activity className="animate-pulse mr-2" size={18} />
            Obteniendo indicadores de hoy...
          </div>
        ) : indicadores ? (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="p-4 bg-emerald-50 dark:bg-emerald-900/20 rounded-xl text-center border border-emerald-100 dark:border-emerald-800/50">
            <p className="text-xs font-medium text-emerald-900 dark:text-emerald-300 mb-1">UF Hoy</p>
            <p className="text-xl font-bold text-emerald-700 dark:text-emerald-400">{formatCurrency(indicadores.uf.valor)}</p>
          </div>
          <div className="p-4 bg-blue-50 dark:bg-blue-900/20 rounded-xl text-center border border-blue-100 dark:border-blue-800/50">
            <p className="text-xs font-medium text-blue-900 dark:text-blue-300 mb-1">UTM</p>
            <p className="text-xl font-bold text-blue-700 dark:text-blue-400">{formatCurrency(indicadores.utm.valor)}</p>
          </div>
          <div className="p-4 bg-amber-50 dark:bg-amber-900/20 rounded-xl text-center border border-amber-100 dark:border-amber-800/50">
            <p className="text-xs font-medium text-amber-900 dark:text-amber-300 mb-1">Dólar Observado</p>
            <p className="text-xl font-bold text-amber-700 dark:text-amber-400">{formatCurrency(indicadores.dolar.valor)}</p>
          </div>
          <div className="p-4 bg-purple-50 dark:bg-purple-900/20 rounded-xl text-center border border-purple-100 dark:border-purple-800/50">
            <p className="text-xs font-medium text-purple-900 dark:text-purple-300 mb-1">Euro</p>
            <p className="text-xl font-bold text-purple-700 dark:text-purple-400">{formatCurrency(indicadores.euro.valor)}</p>
          </div>
          </div>
        ) : (
          <div className="text-sm text-red-500 text-center py-4">
            No se pudo conectar con mindicador.cl
          </div>
        )}
      </Card>

      {/* Quick Actions */}
      <Card title="Acciones Rápidas">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <button
            onClick={() => navigate('/ingreso-documento')}
            className="quick-action"
          >
            <FileText className="mx-auto text-blue-600 dark:text-blue-400 mb-2" size={24} />
            <span className="quick-action-label">Ingresar Documento</span>
          </button>
          <button
            onClick={() => navigate('/asientos')}
            className="quick-action"
          >
            <BarChart3 className="mx-auto text-emerald-600 dark:text-emerald-400 mb-2" size={24} />
            <span className="quick-action-label">Nuevo Asiento</span>
          </button>
          <button
            onClick={() => navigate('/cuenta-corriente')}
            className="quick-action"
          >
            <Download className="mx-auto text-amber-600 dark:text-amber-400 mb-2" size={24} />
            <span className="quick-action-label">Cuenta Corriente</span>
          </button>
          <button
            onClick={() => navigate('/control-integridad')}
            className="quick-action"
          >
            <FileText className="mx-auto text-teal-600 mb-2" size={24} />
            <span className="quick-action-label">Control de Integridad</span>
          </button>
        </div>
      </Card>

      {/* Integración SII Demo */}
      <Card title="Herramientas SII">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-4 bg-gray-50 dark:bg-gray-800/50 rounded-xl border border-gray-100 dark:border-gray-800">
            <div className="flex items-center gap-2 mb-3">
              <Calendar size={18} className="text-primary dark:text-blue-400" />
              <span className="font-medium text-gray-900 dark:text-gray-100">Tablas Tributarias</span>
            </div>
            <p className="text-xs text-gray-600 dark:text-gray-400 mb-3">Descarga las últimas tablas del SII directamente</p>
            <button
              onClick={() => {
                const tablas = SIIService.descargarTablas();
                showToast('success', 'Tablas descargadas', `UF ${tablas.uf.valor}, UTM ${tablas.utm}, UTA ${tablas.uta}`);
              }}
              className="w-full px-3 py-2 bg-primary text-white rounded-lg text-sm hover:bg-primary/90 transition-colors"
            >
              Descargar Tablas
            </button>
          </div>

          <div className="p-4 bg-gray-50 dark:bg-gray-800/50 rounded-xl border border-gray-100 dark:border-gray-800">
            <div className="flex items-center gap-2 mb-3">
              <Activity size={18} className="text-primary dark:text-blue-400" />
              <span className="font-medium text-gray-900 dark:text-gray-100">Validar RUT</span>
            </div>
            <p className="text-xs text-gray-600 dark:text-gray-400 mb-3">Verifica si un RUT es válido según algoritmo SII</p>
            <button
              onClick={() => {
                const result = SIIService.validarRUT('76.543.210-1');
                showToast('info', 'Validación RUT', `RUT 76.543.210-1 — Válido: ${result.valido ? 'Sí' : 'No'}, DV: ${result.digitoVerificador}`);
              }}
              className="w-full px-3 py-2 bg-primary text-white rounded-lg text-sm hover:bg-primary/90 transition-colors"
            >
              Probar Validación
            </button>
          </div>

          <div className="p-4 bg-gray-50 dark:bg-gray-800/50 rounded-xl border border-gray-100 dark:border-gray-800">
            <div className="flex items-center gap-2 mb-3">
              <DollarSign size={18} className="text-primary dark:text-blue-400" />
              <span className="font-medium text-gray-900 dark:text-gray-100">Calcular PPM</span>
            </div>
            <p className="text-xs text-gray-600 dark:text-gray-400 mb-3">Pro rata PPM afecto según renta imponible</p>
            <button
              onClick={() => {
                const ppm = SIIService.calcularPPM(1500000);
                showToast('info', 'Cálculo PPM', `Renta $1.500.000 — PPM ${ppm.porcentaje}%: $${ppm.monto.toLocaleString('es-CL')}`);
              }}
              className="w-full px-3 py-2 bg-primary text-white rounded-lg text-sm hover:bg-primary/90 transition-colors"
            >
              Calcular PPM
            </button>
          </div>
        </div>
      </Card>
    </div>
  );
}
