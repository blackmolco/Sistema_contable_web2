import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Wallet, Plus, Save, Calculator, ChevronDown, ChevronUp, CheckCircle2, Pencil, Trash2, Search, History, FileDown, Settings } from 'lucide-react';
import { Card } from '../components/ui/Cards';
import { Button, Input, SearchSelect } from '../components/ui/FormElements';
import { Modal } from '../components/ui/Modal';
import { useConfirm } from '../components/ui/ConfirmDialog';
import { formatCurrency } from '../utils/calculos';
import { useApp } from '../context/AppContext';
import { useAppStore } from '../stores/appStore';
import { useAuthStore } from '../stores/authStore';
import { apiFetch, apiFetchRaw } from '../services/httpClient';
import { getErrorMessage } from '../services/errorHandler';
import { AFP_DATA } from '../data/normativa';
import { useNavigate } from 'react-router-dom';
import { generarPDFLiquidacionRemuneraciones } from '../services/reportesPdf';
import { PasosRemuneraciones } from '../components/remuneraciones/PasosRemuneraciones';
import { FormularioMes } from '../components/remuneraciones/FormularioMes';
import { DetalleLiquidacion } from '../components/remuneraciones/DetalleLiquidacion';
import { PanelContabilizar, VistaPrevia } from '../components/remuneraciones/PanelContabilizar';
import { DatosMes, datosDelMes, errorEnDatos, mismosDatos, nombreMes, pasoActual } from '../utils/remuneraciones';
import { saldosPorDocumento } from '../utils/auxiliarTrabajador';
import { usePuedeCargarIndicadores } from '../services/permisoIndicadores';

interface Trabajador {
  id: string;
  rut: string;
  nombres: string;
  apellidos: string;
  cargo: string | null;
  fechaIngreso: string;
  tipoContrato: string;
  sueldoBase: number;
  colacion: number;
  movilizacion: number;
  afp: string;
  tasaAfp: number;
  isapre: string | null;
  saludPactado: number;
  tramoAsignacionFamiliar: 'A' | 'B' | 'C' | 'D';
  cargasSimples: number;
  cargasMaternales: number;
  cargasInvalidez: number;
  tipoTrabajadorPrevired: string;
  estado: string;
}

interface Indice {
  periodo: string;
  valorUf: number;
  valorUtm: number;
  sueldoMinimo: number;
  topeAfpSaludUf: number;
  topeCesantiaUf: number;
  tasaSis: number;
  valorTramoA: number;
  valorTramoB: number;
  valorTramoC: number;
}

interface EmpresaInfo {
  id: string;
  razonSocial: string;
  rut: string;
  mutualNombre: string | null;
  mutualTasaPct: number | null;
}

interface CuentaConcepto {
  concepto: string;
  label: string;
  codigoDefault: string;
  cuentaId: string | null;
  cuentaCodigo: string | null;
  cuentaNombre: string | null;
  esPersonalizada: boolean;
}

interface CuentaOpcion {
  id: string;
  codigo: string;
  nombre: string;
}

interface Liquidacion {
  id: string;
  trabajadorId: string;
  periodo: string;
  diasTrabajados: number;
  sueldoBase: number;
  horasExtras: number;
  gratificacion: number;
  colacion: number;
  movilizacion: number;
  asignacionFamiliar: number;
  totalHaberes?: number;
  totalImponible: number;
  descuentoAFP: number;
  descuentoSalud: number;
  descuentoAFC: number;
  descuentoImpuesto: number;
  anticipos: number;
  prestamos: number;
  totalDescuentos: number;
  sueldoLiquido: number;
  estado: string;
  asientoId: string | null;
  bonos: number;
  montoHorasExtras: number;
  otrosDescuentos?: number;
  aporteSis?: number;
  aporteReformaPrevisional?: number;
  aporteMutual?: number;
  aporteAfcEmpresa?: number;
  costoTotalEmpresa?: number;
  datosIngreso?: Partial<DatosMes> | null;
}

const periodoActual = () => new Date().toISOString().slice(0, 7);

const initialTrabajadorForm = {
  rut: '', nombres: '', apellidos: '', cargo: '', fechaIngreso: new Date().toISOString().split('T')[0],
  tipoContrato: 'indefinido', sueldoBase: '', colacion: 0, movilizacion: 0,
  afp: AFP_DATA[0]?.nombre || '', tasaAfp: (10 + (AFP_DATA[0]?.comisionFija || 0)) / 100,
  esFonasa: true, isapre: '', saludPactado: 0,
  tramoAsignacionFamiliar: 'D' as 'A' | 'B' | 'C' | 'D', cargasSimples: 0, cargasMaternales: 0, cargasInvalidez: 0,
  tipoTrabajadorPrevired: '0',
};

const MUTUALES = ['ACHS', 'Mutual de Seguridad CChC', 'IST', 'ISL (Estado)', 'Otra'];
const initialMutualForm = { mutualNombre: MUTUALES[0], mutualTasaPct: 0.90 };

export default function Remuneraciones() {
  const { state, showToast } = useApp();
  const navigate = useNavigate();
  const confirmDialog = useConfirm();
  const empresaId = useAppStore(s => s.empresaActiva?.id ?? null);
  const rol = useAuthStore(s => s.user?.rol);
  const esAdminGlobal = rol === 'admin' || rol === 'administrador';
  // Mutual es config "de administrador de la empresa": admin global o el
  // supervisor de esa misma empresa pueden editarla (igual que Usuarios,
  // Periodos y Auditoría — ver backend/routes/empresas.js).
  const puedeConfigurarMutual = esAdminGlobal || rol === 'supervisor';
  const puedeCargarIndicadores = usePuedeCargarIndicadores();

  const [periodo, setPeriodo] = useState(periodoActual());
  const [trabajadores, setTrabajadores] = useState<Trabajador[]>([]);
  const [liquidaciones, setLiquidaciones] = useState<Record<string, Liquidacion>>({});
  const [indice, setIndice] = useState<Indice | null | undefined>(undefined); // undefined = cargando
  const [loading, setLoading] = useState(false);

  const [mostrarFormTrabajador, setMostrarFormTrabajador] = useState(false);
  const [formTrabajador, setFormTrabajador] = useState(initialTrabajadorForm);
  const [guardandoTrabajador, setGuardandoTrabajador] = useState(false);
  const [editandoTrabajadorId, setEditandoTrabajadorId] = useState<string | null>(null);
  const [cambiandoEstadoId, setCambiandoEstadoId] = useState<string | null>(null);
  const [eliminandoId, setEliminandoId] = useState<string | null>(null);

  const [mutual, setMutual] = useState<EmpresaInfo | null>(null);
  const [mostrarFormMutual, setMostrarFormMutual] = useState(false);
  const [formMutual, setFormMutual] = useState(initialMutualForm);
  const [guardandoMutual, setGuardandoMutual] = useState(false);

  const [filaAbierta, setFilaAbierta] = useState<string | null>(null);
  // Solo lo que se esta editando, por periodo y trabajador. Lo guardado se
  // deriva de la liquidacion (ver datosDelMes).
  const [ediciones, setEdiciones] = useState<Record<string, DatosMes>>({});
  // "empresa|periodo" de los datos en pantalla: mientras no coincida con la
  // seleccion no se muestran, para no llenar un mes con datos de otro.
  const [cargado, setCargado] = useState('');
  const ultimaCarga = useRef(0);
  const [errorCarga, setErrorCarga] = useState(false);
  const [vistaPrevia, setVistaPrevia] = useState<VistaPrevia | null>(null);
  const [cargandoVista, setCargandoVista] = useState(false);
  const [mostrarConfig, setMostrarConfig] = useState(false);
  const [calculando, setCalculando] = useState<string | null>(null);

  const [centralizando, setCentralizando] = useState(false);
  const [descentralizando, setDescentralizando] = useState(false);
  const [busqueda, setBusqueda] = useState('');
  const [historialTrabajador, setHistorialTrabajador] = useState<Trabajador | null>(null);
  const [historialLiquidaciones, setHistorialLiquidaciones] = useState<Liquidacion[]>([]);
  const [cargandoHistorial, setCargandoHistorial] = useState(false);
  const [generandoPdfId, setGenerandoPdfId] = useState<string | null>(null);
  const [eliminandoLiqId, setEliminandoLiqId] = useState<string | null>(null);

  const [cuentasConfig, setCuentasConfig] = useState<CuentaConcepto[]>([]);
  const [cuentasDisponibles, setCuentasDisponibles] = useState<CuentaOpcion[]>([]);
  const [mostrarCuentasConfig, setMostrarCuentasConfig] = useState(false);
  const [guardandoConcepto, setGuardandoConcepto] = useState<string | null>(null);

  const cargarTodo = useCallback(async () => {
    if (!empresaId) { setTrabajadores([]); return; }
    setLoading(true);
    setVistaPrevia(null);
    setErrorCarga(false);
    const carga = ++ultimaCarga.current;
    try {
      const [dataTrab, dataIndice, dataLiq, dataEmpresas] = await Promise.all([
        apiFetch<Trabajador[] | { data: Trabajador[] }>(`/api/trabajadores?empresaId=${encodeURIComponent(empresaId)}`),
        apiFetch<Indice | null>(`/api/indices-previsionales?periodo=${periodo}`),
        apiFetch<Liquidacion[] | { data: Liquidacion[] }>(`/api/trabajadores/liquidaciones?empresaId=${encodeURIComponent(empresaId)}&periodo=${periodo}`),
        apiFetch<EmpresaInfo[]>('/api/empresas'),
      ]);
      if (carga !== ultimaCarga.current) return;
      setTrabajadores(Array.isArray(dataTrab) ? dataTrab : (dataTrab as { data: Trabajador[] }).data ?? []);
      setIndice(dataIndice ?? null);
      const liqArray = Array.isArray(dataLiq) ? dataLiq : (dataLiq as { data: Liquidacion[] }).data ?? [];
      setLiquidaciones(Object.fromEntries(liqArray.map(l => [l.trabajadorId, l])));
      setMutual(dataEmpresas.find(e => e.id === empresaId) ?? null);
      setCargado(`${empresaId}|${periodo}`);
    } catch (err) {
      if (carga !== ultimaCarga.current) return;
      setErrorCarga(true);
      showToast('error', 'Error', `No se pudo cargar la información: ${getErrorMessage(err)}`);
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [empresaId, periodo]);

  useEffect(() => { cargarTodo(); }, [cargarTodo]);
  // Al cambiar de mes o de empresa se descarta lo escrito y no calculado.
  useEffect(() => { setEdiciones({}); setFilaAbierta(null); }, [empresaId, periodo]);

  const cargarCuentasConfig = useCallback(async () => {
    if (!empresaId) return;
    try {
      const [config, cuentas] = await Promise.all([
        apiFetch<CuentaConcepto[]>(`/api/empresas/${empresaId}/cuentas-remuneraciones`),
        apiFetch<CuentaOpcion[] | { data: CuentaOpcion[] }>(`/api/cuentas?empresaId=${encodeURIComponent(empresaId)}&limit=100`),
      ]);
      setCuentasConfig(config);
      setCuentasDisponibles(Array.isArray(cuentas) ? cuentas : (cuentas as { data: CuentaOpcion[] }).data ?? []);
    } catch (err) {
      showToast('error', 'Error', `No se pudo cargar la configuración de cuentas: ${getErrorMessage(err)}`);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [empresaId]);

  useEffect(() => { if (mostrarCuentasConfig) cargarCuentasConfig(); }, [mostrarCuentasConfig, cargarCuentasConfig]);

  const guardarCuentaConcepto = async (concepto: string, cuentaId: string) => {
    if (!empresaId) return;
    setGuardandoConcepto(concepto);
    try {
      const res = await apiFetchRaw(`/api/empresas/${empresaId}/cuentas-remuneraciones`, {
        method: 'PATCH',
        body: JSON.stringify({ [concepto]: cuentaId || null }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Error ${res.status}`);
      cargarCuentasConfig();
    } catch (err) {
      showToast('error', 'Error al guardar', getErrorMessage(err));
    } finally {
      setGuardandoConcepto(null);
    }
  };

  const guardarTrabajador = async () => {
    if (!formTrabajador.rut || !formTrabajador.nombres || !formTrabajador.apellidos || !formTrabajador.sueldoBase) {
      showToast('error', 'Datos incompletos', 'RUT, nombres, apellidos y sueldo base son obligatorios.');
      return;
    }
    if (!empresaId) { showToast('error', 'Sin empresa', 'Selecciona una empresa primero.'); return; }
    setGuardandoTrabajador(true);
    try {
      const body = {
        rut: formTrabajador.rut,
        nombres: formTrabajador.nombres,
        apellidos: formTrabajador.apellidos,
        cargo: formTrabajador.cargo || null,
        fechaIngreso: formTrabajador.fechaIngreso,
        tipoContrato: formTrabajador.tipoContrato,
        sueldoBase: Number(formTrabajador.sueldoBase),
        colacion: Number(formTrabajador.colacion) || 0,
        movilizacion: Number(formTrabajador.movilizacion) || 0,
        afp: formTrabajador.afp,
        tasaAfp: Number(formTrabajador.tasaAfp),
        isapre: formTrabajador.esFonasa ? null : (formTrabajador.isapre || null),
        saludPactado: formTrabajador.esFonasa ? 0 : Number(formTrabajador.saludPactado) || 0,
        tramoAsignacionFamiliar: formTrabajador.tramoAsignacionFamiliar,
        cargasSimples: Number(formTrabajador.cargasSimples) || 0,
        cargasMaternales: Number(formTrabajador.cargasMaternales) || 0,
        cargasInvalidez: Number(formTrabajador.cargasInvalidez) || 0,
        tipoTrabajadorPrevired: formTrabajador.tipoTrabajadorPrevired,
        empresaId,
      };
      const editando = editandoTrabajadorId;
      const res = await apiFetchRaw(editando ? `/api/trabajadores/${editando}` : '/api/trabajadores', {
        method: editando ? 'PUT' : 'POST',
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Error ${res.status}`);
      setTrabajadores(t => editando ? t.map(x => x.id === editando ? data : x) : [...t, data]);
      setMostrarFormTrabajador(false);
      setEditandoTrabajadorId(null);
      setFormTrabajador(initialTrabajadorForm);
      showToast('success', editando ? 'Trabajador actualizado' : 'Trabajador agregado', `${data.nombres} ${data.apellidos} quedó ${editando ? 'actualizado' : 'registrado'}.`);
    } catch (err) {
      showToast('error', 'Error al guardar', getErrorMessage(err));
    } finally {
      setGuardandoTrabajador(false);
    }
  };

  const iniciarEdicionTrabajador = (t: Trabajador) => {
    setEditandoTrabajadorId(t.id);
    setFormTrabajador({
      rut: t.rut, nombres: t.nombres, apellidos: t.apellidos, cargo: t.cargo || '', fechaIngreso: t.fechaIngreso.slice(0, 10),
      tipoContrato: t.tipoContrato, sueldoBase: String(t.sueldoBase), colacion: t.colacion, movilizacion: t.movilizacion,
      afp: t.afp, tasaAfp: t.tasaAfp,
      esFonasa: !t.isapre, isapre: t.isapre || '', saludPactado: t.saludPactado,
      tramoAsignacionFamiliar: t.tramoAsignacionFamiliar, cargasSimples: t.cargasSimples, cargasMaternales: t.cargasMaternales, cargasInvalidez: t.cargasInvalidez,
      tipoTrabajadorPrevired: t.tipoTrabajadorPrevired,
    });
    setMostrarFormTrabajador(true);
  };

  const cambiarEstadoTrabajador = async (t: Trabajador, nuevoEstado: string) => {
    setCambiandoEstadoId(t.id);
    try {
      const res = await apiFetchRaw(`/api/trabajadores/${t.id}`, { method: 'PUT', body: JSON.stringify({ estado: nuevoEstado }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Error ${res.status}`);
      setTrabajadores(ts => ts.map(x => x.id === t.id ? data : x));
    } catch (err) {
      showToast('error', 'Error al cambiar estado', getErrorMessage(err));
    } finally {
      setCambiandoEstadoId(null);
    }
  };

  const eliminarTrabajador = async (t: Trabajador) => {
    const ok = await confirmDialog({
      title: 'Eliminar trabajador',
      message: `¿Eliminar a ${t.nombres} ${t.apellidos}? Si ya tiene liquidaciones registradas no se puede borrar sin perder ese historial — en ese caso se marcará como desvinculado en vez de eliminarse.`,
      confirmText: 'Eliminar',
      variant: 'danger',
    });
    if (!ok) return;
    setEliminandoId(t.id);
    try {
      const res = await apiFetchRaw(`/api/trabajadores/${t.id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Error ${res.status}`);
      if (data.borrado) {
        setTrabajadores(ts => ts.filter(x => x.id !== t.id));
        showToast('success', 'Trabajador eliminado', `${t.nombres} ${t.apellidos} fue eliminado.`);
      } else {
        showToast('warning', 'No se pudo eliminar', data.message);
        cargarTodo();
      }
    } catch (err) {
      showToast('error', 'Error al eliminar', getErrorMessage(err));
    } finally {
      setEliminandoId(null);
    }
  };

  const guardarMutual = async () => {
    if (!empresaId) return;
    setGuardandoMutual(true);
    try {
      const res = await apiFetchRaw(`/api/empresas/${empresaId}/mutual`, { method: 'PATCH', body: JSON.stringify(formMutual) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Error ${res.status}`);
      setMutual(data);
      setMostrarFormMutual(false);
      showToast('success', 'Mutual actualizada', `Se guardó ${formMutual.mutualNombre} — ${formMutual.mutualTasaPct}%.`);
    } catch (err) {
      showToast('error', 'Error al guardar', getErrorMessage(err));
    } finally {
      setGuardandoMutual(false);
    }
  };

  const claveEdicion = (trabajadorId: string) => `${periodo}|${trabajadorId}`;

  const calcularLiquidacion = async (t: Trabajador) => {
    if (!empresaId || !indice) return;
    const datos = ediciones[claveEdicion(t.id)] ?? datosDelMes(t, liquidaciones[t.id], periodo);
    const problema = errorEnDatos(datos);
    if (problema) { showToast('error', 'Revisa los datos', problema); return; }
    setCalculando(t.id);
    try {
      const body = { trabajadorId: t.id, periodo, empresaId, ...datos };
      const res = await apiFetchRaw('/api/trabajadores/liquidaciones/calcular', { method: 'POST', body: JSON.stringify(body) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Error ${res.status}`);
      setLiquidaciones(l => ({ ...l, [t.id]: { ...data, datosIngreso: data.datosIngreso ?? datos } }));
      setEdiciones(e => { const siguientes = { ...e }; delete siguientes[claveEdicion(t.id)]; return siguientes; });
      setVistaPrevia(null);
      showToast('success', 'Liquidación guardada', `Líquido a pagar: ${formatCurrency(data.sueldoLiquido)}`);
    } catch (err) {
      showToast('error', 'Error al calcular', getErrorMessage(err));
    } finally {
      setCalculando(null);
    }
  };

  const verComprobante = async () => {
    if (!empresaId) return;
    setCargandoVista(true);
    try {
      const res = await apiFetchRaw('/api/trabajadores/liquidaciones/vista-previa', { method: 'POST', body: JSON.stringify({ empresaId, periodo }) });
      if (res.status === 404) { setVistaPrevia({}); return; }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Error ${res.status}`);
      setVistaPrevia(data);
    } catch (err) {
      showToast('error', 'No se puede contabilizar', getErrorMessage(err));
    } finally {
      setCargandoVista(false);
    }
  };

  const centralizar = async () => {
    if (!empresaId) return;
    const pendientes = trabajadores.filter(t => liquidaciones[t.id] && !liquidaciones[t.id].asientoId);
    if (pendientes.length === 0) {
      showToast('warning', 'Nada que contabilizar', 'No hay liquidaciones calculadas y sin contabilizar en este mes.');
      return;
    }
    setCentralizando(true);
    try {
      const res = await apiFetchRaw('/api/trabajadores/liquidaciones/centralizar', { method: 'POST', body: JSON.stringify({ empresaId, periodo }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Error ${res.status}`);
      showToast('success', 'Remuneraciones contabilizadas', `Comprobante N° ${data.numero} generado con ${pendientes.length} liquidación(es).`);
      window.dispatchEvent(new Event('scc:login')); // trae el comprobante nuevo
      cargarTodo();
    } catch (err) {
      showToast('error', 'Error al contabilizar', getErrorMessage(err));
    } finally {
      setCentralizando(false);
    }
  };

  const descentralizar = async () => {
    if (!empresaId) return;
    const ok = await confirmDialog({
      title: 'Deshacer contabilización',
      message: `Esto anula el comprobante de ${nombreMes(periodo)} y deja las liquidaciones disponibles para recalcular. Si ya registraste pagos de ese mes, revísalos. Solo funciona si el período contable sigue abierto.`,
      confirmText: 'Deshacer',
      variant: 'warning',
    });
    if (!ok) return;
    setDescentralizando(true);
    try {
      const res = await apiFetchRaw('/api/trabajadores/liquidaciones/descentralizar', { method: 'POST', body: JSON.stringify({ empresaId, periodo }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Error ${res.status}`);
      showToast('success', 'Contabilización deshecha', `Se liberaron ${data.liquidacionesLiberadas} liquidación(es) de ${nombreMes(periodo)}.`);
      window.dispatchEvent(new Event('scc:login'));
      cargarTodo();
    } catch (err) {
      showToast('error', 'Error al deshacer', getErrorMessage(err));
    } finally {
      setDescentralizando(false);
    }
  };

  const verHistorial = async (t: Trabajador) => {
    setHistorialTrabajador(t);
    setCargandoHistorial(true);
    try {
      const data = await apiFetch<Liquidacion[] | { data: Liquidacion[] }>(`/api/trabajadores/liquidaciones?trabajadorId=${t.id}&empresaId=${encodeURIComponent(empresaId ?? '')}`);
      setHistorialLiquidaciones(Array.isArray(data) ? data : (data as { data: Liquidacion[] }).data ?? []);
    } catch (err) {
      showToast('error', 'Error', `No se pudo cargar el historial: ${getErrorMessage(err)}`);
    } finally {
      setCargandoHistorial(false);
    }
  };

  const descargarPdf = async (t: Trabajador, liq: Liquidacion) => {
    setGenerandoPdfId(t.id);
    try {
      // Los índices del período de la liquidación, no los del selector de
      // arriba — pueden no coincidir si se descarga desde el historial.
      const indiceDelPeriodo = liq.periodo === periodo && indice ? indice : await apiFetch<Indice | null>(`/api/indices-previsionales?periodo=${liq.periodo}`);
      if (!indiceDelPeriodo) {
        showToast('error', 'Faltan índices', `No hay índices previsionales cargados para ${liq.periodo}.`);
        return;
      }
      generarPDFLiquidacionRemuneraciones(t, liq, liq.periodo, mutual, indiceDelPeriodo);
    } catch (err) {
      showToast('error', 'Error al generar PDF', getErrorMessage(err));
    } finally {
      setGenerandoPdfId(null);
    }
  };

  const eliminarLiquidacion = async (t: Trabajador, liq: Liquidacion) => {
    const ok = await confirmDialog({
      title: 'Eliminar liquidación',
      message: `¿Eliminar la liquidación de ${liq.periodo} de ${t.nombres} ${t.apellidos}? Se puede volver a calcular después si hace falta.`,
      confirmText: 'Eliminar',
      variant: 'danger',
    });
    if (!ok) return;
    setEliminandoLiqId(liq.id);
    try {
      const res = await apiFetchRaw(`/api/trabajadores/liquidaciones/${liq.id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Error ${res.status}`);
      setLiquidaciones(ls => { const next = { ...ls }; delete next[t.id]; return next; });
      setEdiciones(e => { const siguientes = { ...e }; delete siguientes[claveEdicion(t.id)]; return siguientes; });
      setVistaPrevia(null);
      showToast('success', 'Liquidación eliminada', `Se eliminó la liquidación de ${liq.periodo}.`);
    } catch (err) {
      showToast('error', 'Error al eliminar', getErrorMessage(err));
    } finally {
      setEliminandoLiqId(null);
    }
  };

  const alDia = cargado === `${empresaId}|${periodo}`;
  const conLiquidacion = alDia ? trabajadores.filter(t => liquidaciones[t.id]) : [];
  const totalPendientesCentralizar = conLiquidacion.filter(t => !liquidaciones[t.id].asientoId).length;
  const centralizadas = conLiquidacion.map(t => liquidaciones[t.id]).filter(l => l.asientoId);
  const activos = trabajadores.filter(t => t.estado === 'activo');

  // Comprobantes y saldo por pagar salen de la contabilidad ya sincronizada;
  // mientras no llegue el comprobante no se afirma nada del pago.
  const saldos = useMemo(() => saldosPorDocumento(state.asientos ?? [], state.cuentas), [state.asientos, state.cuentas]);
  const idsAsientos = [...new Set(centralizadas.map(l => l.asientoId as string))];
  const comprobantes = idsAsientos.flatMap(id => {
    const a = (state.asientos ?? []).find(x => x.id === id);
    return a ? [{ id, numero: a.numero }] : [];
  });
  const porPagar = centralizadas.length > 0 && comprobantes.length === idsAsientos.length
    ? centralizadas.reduce((suma, l) => {
      let saldo = 0;
      saldos.forEach((valor, clave) => { if (clave.endsWith(`|${l.id}-pagar`)) saldo += valor; });
      return suma + saldo;
    }, 0)
    : null;

  const sinCalcular = alDia ? trabajadores.filter(t => {
    const edicion = ediciones[claveEdicion(t.id)];
    return edicion && liquidaciones[t.id] && !mismosDatos(edicion, datosDelMes(t, liquidaciones[t.id], periodo));
  }).map(t => `${t.nombres} ${t.apellidos}`.trim()) : [];

  const paso = pasoActual({
    hayIndicadores: indice !== null, activos: activos.length,
    calculados: alDia ? activos.filter(t => liquidaciones[t.id]).length : 0,
    pendientes: totalPendientesCentralizar, centralizadas: centralizadas.length,
    viendoComprobante: vistaPrevia !== null, porPagar,
  });

  // Con un solo trabajador no hay nada que elegir: se abre de inmediato.
  const unico = trabajadores.length === 1 ? trabajadores[0].id : null;
  useEffect(() => { if (unico && alDia) setFilaAbierta(unico); }, [unico, alDia]);

  const busquedaNorm = busqueda.trim().toLowerCase();
  const trabajadoresFiltrados = busquedaNorm
    ? trabajadores.filter(t => `${t.nombres} ${t.apellidos} ${t.rut}`.toLowerCase().includes(busquedaNorm))
    : trabajadores;
  const accion = 'inline-flex items-center gap-1 rounded px-1.5 py-1 text-xs text-gray-600 hover:bg-gray-100 hover:text-gray-900 disabled:opacity-50 dark:text-gray-400 dark:hover:bg-gray-800';

  return (
    <div className="space-y-4 max-w-6xl mx-auto">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-primary/10 rounded-lg">
            <Wallet className="text-primary" size={24} />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">Remuneraciones</h1>
            <p className="text-sm text-gray-500 mt-1 dark:text-gray-400">Liquida los sueldos del mes, contabilízalos y registra el pago.</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <label htmlFor="periodo-remuneraciones" className="text-sm font-medium text-gray-600 dark:text-gray-300">Mes</label>
          <input id="periodo-remuneraciones" type="month" value={periodo} onChange={(e) => { if (e.target.value) setPeriodo(e.target.value); }} className="cc-field px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-primary/20 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100" />
        </div>
      </div>

      <PasosRemuneraciones actual={paso} />

      {/* Indicadores del mes */}
      <div className={`flex flex-wrap items-center justify-between gap-2 text-sm ${indice === null ? 'rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200' : 'text-gray-600 dark:text-gray-400'}`}>
        <p className="flex items-center gap-1.5">
          {indice === undefined || !alDia ? 'Cargando el mes…' : indice ? (
            <>
              <CheckCircle2 size={15} className="text-emerald-600" aria-hidden="true" />
              Indicadores Previred de {nombreMes(periodo)} cargados (UF {formatCurrency(indice.valorUf)}, mínimo {formatCurrency(indice.sueldoMinimo)})
            </>
          ) : (
            <>Faltan los indicadores Previred de {nombreMes(periodo)}. {puedeCargarIndicadores ? 'Impórtalos antes de calcular.' : 'Pide al administrador que los cargue antes de calcular.'}</>
          )}
        </p>
        <button type="button" onClick={() => navigate('/indicadores-previred')} className="text-xs font-semibold text-primary hover:underline dark:text-blue-300">
          {puedeCargarIndicadores ? 'Cargar o editar indicadores' : 'Ver indicadores'}
        </button>
      </div>

      {/* Trabajadores + liquidaciones del mes */}
      <Card
        title={`Trabajadores (${trabajadoresFiltrados.length}${busqueda ? ` de ${trabajadores.length}` : ''})`}
        action={<Button size="sm" variant="secondary" icon={<Plus size={14} />} onClick={() => { setEditandoTrabajadorId(null); setFormTrabajador(initialTrabajadorForm); setMostrarFormTrabajador(true); }}>Nuevo trabajador</Button>}
      >
        {trabajadores.length > 1 && (
          <div className="relative mb-3">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              aria-label="Buscar trabajador"
              value={busqueda}
              onChange={e => setBusqueda(e.target.value)}
              placeholder="Buscar por nombre o RUT..."
              className="cc-field w-full pl-8 pr-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-primary/20 dark:border-gray-700 dark:bg-gray-800"
            />
          </div>
        )}
        {errorCarga ? (
          <div className="py-8 text-center text-sm text-gray-500">
            No se pudo cargar el mes. <button type="button" onClick={cargarTodo} className="font-semibold text-primary hover:underline">Reintentar</button>
          </div>
        ) : loading || (!alDia && empresaId) ? (
          <div className="py-8 text-center text-gray-400 text-sm">Cargando...</div>
        ) : trabajadores.length === 0 ? (
          <div className="py-8 text-center text-gray-500 text-sm">Agrega el primer trabajador con «Nuevo trabajador».</div>
        ) : trabajadoresFiltrados.length === 0 ? (
          <div className="py-8 text-center text-gray-400 text-sm">Ningún trabajador coincide con "{busqueda}".</div>
        ) : (
          <div className="divide-y divide-gray-100 dark:divide-gray-800">
            {trabajadoresFiltrados.map(t => {
              const liq = liquidaciones[t.id];
              const abierta = filaAbierta === t.id;
              const contabilizada = Boolean(liq?.asientoId);
              const datos = ediciones[claveEdicion(t.id)] ?? datosDelMes(t, liq, periodo);
              const inactivo = t.estado !== 'activo';
              return (
                <div key={t.id} className={`py-3 ${inactivo ? 'opacity-70' : ''}`}>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-[12rem] flex-1">
                      <p className="font-medium text-gray-900 truncate dark:text-gray-100">
                        {t.nombres} {t.apellidos}
                        {inactivo && <span className="ml-2 inline-flex items-center text-[11px] px-1.5 py-0.5 rounded-full font-medium bg-gray-200 text-gray-600 align-middle">{t.estado === 'suspendido' ? 'Suspendido' : 'Desvinculado'}</span>}
                      </p>
                      <p className="text-xs text-gray-500 truncate">{t.cargo || 'Sin cargo'} · {t.isapre || 'Fonasa'}{t.tipoTrabajadorPrevired === '1' || t.tipoTrabajadorPrevired === '2' ? ' · Pensionado' : ` · ${t.afp}`}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`text-xs px-2 py-1 rounded-full font-medium ${contabilizada ? 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-200' : liq ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200' : 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300'}`}>
                        {liq ? `${contabilizada ? 'Contabilizada' : 'Calculada'}: ${formatCurrency(liq.sueldoLiquido)}` : 'Sin calcular'}
                      </span>
                      <Button size="sm" variant={abierta || liq ? 'secondary' : 'primary'} aria-expanded={abierta} icon={abierta ? <ChevronUp size={14} /> : <ChevronDown size={14} />} onClick={() => setFilaAbierta(abierta ? null : t.id)}>
                        {abierta ? 'Cerrar' : contabilizada ? 'Ver liquidación' : 'Ingresar datos del mes'}
                      </Button>
                    </div>
                  </div>

                  {abierta && (
                    <div className="mt-3 space-y-4">
                      <div className="rounded-xl border border-gray-200 bg-gray-50 p-4 dark:border-gray-700 dark:bg-gray-800/50">
                        {contabilizada && (
                          <p className="mb-3 text-sm text-blue-800 bg-blue-50 border border-blue-200 rounded-lg px-3 py-2 dark:bg-blue-950/40 dark:text-blue-200 dark:border-blue-800">
                            Este mes ya está contabilizado. Para cambiar un dato, primero usa «Deshacer contabilización».
                          </p>
                        )}
                        <FormularioMes
                          idBase={`liq-${t.id}`}
                          datos={datos}
                          soloLectura={contabilizada}
                          onCambio={(nuevos) => { setEdiciones(e => ({ ...e, [claveEdicion(t.id)]: nuevos })); setVistaPrevia(null); }}
                        />
                        {!contabilizada && (
                          <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
                            {liq && (
                              <Button size="sm" variant="ghost" icon={<Trash2 size={14} />} loading={eliminandoLiqId === liq.id} onClick={() => eliminarLiquidacion(t, liq)}>
                                Eliminar liquidación
                              </Button>
                            )}
                            <Button
                              variant={liq && !sinCalcular.includes(`${t.nombres} ${t.apellidos}`.trim()) ? 'secondary' : 'primary'}
                              icon={<Calculator size={16} />}
                              loading={calculando === t.id}
                              disabled={!indice}
                              onClick={() => calcularLiquidacion(t)}
                            >
                              Calcular y guardar
                            </Button>
                          </div>
                        )}
                      </div>

                      {liq && (
                        <DetalleLiquidacion
                          liq={liq}
                          salud={t.isapre || 'Fonasa (7%)'}
                          generandoPdf={generandoPdfId === t.id}
                          onPdf={indice ? () => descargarPdf(t, liq) : undefined}
                        />
                      )}

                      <div className="flex flex-wrap items-center gap-1">
                        <span className="text-xs font-medium text-gray-500">Ficha del trabajador:</span>
                        <button type="button" onClick={() => iniciarEdicionTrabajador(t)} className={accion}><Pencil size={13} />Editar</button>
                        <button type="button" onClick={() => verHistorial(t)} className={accion}><History size={13} />Historial</button>
                        <button type="button" onClick={() => cambiarEstadoTrabajador(t, inactivo ? 'activo' : 'desvinculado')} disabled={cambiandoEstadoId === t.id} className={accion}>
                          {inactivo ? 'Reactivar' : 'Desvincular'}
                        </button>
                        <button type="button" onClick={() => eliminarTrabajador(t)} disabled={eliminandoId === t.id} className={accion}><Trash2 size={13} />Eliminar</button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {alDia && trabajadores.length > 0 && (
        <PanelContabilizar
          periodo={periodo}
          pendientes={totalPendientesCentralizar}
          centralizadas={centralizadas.length}
          comprobantes={comprobantes}
          porPagar={porPagar}
          sinCalcular={sinCalcular}
          vistaPrevia={vistaPrevia}
          cargandoVista={cargandoVista}
          centralizando={centralizando}
          descentralizando={descentralizando}
          onVer={verComprobante}
          onVolver={() => setVistaPrevia(null)}
          onConfirmar={centralizar}
          onDeshacer={descentralizar}
        />
      )}

      {/* Configuracion de la empresa: se toca pocas veces */}
      <Card>
        <button type="button" onClick={() => setMostrarConfig(v => !v)} aria-expanded={mostrarConfig} className="w-full flex items-center justify-between gap-3 text-left">
          <span className="flex items-center gap-2">
            <Settings size={18} className="text-gray-500" />
            <span className="font-semibold text-gray-800 dark:text-gray-100">Configuración: mutual y cuentas contables</span>
          </span>
          {mostrarConfig ? <ChevronUp size={16} className="text-gray-400" /> : <ChevronDown size={16} className="text-gray-400" />}
        </button>
        {mostrarConfig && (
          <div className="mt-4 space-y-5">
            <div>
              <div className="flex items-center justify-between mb-1">
                <h3 className="text-sm font-semibold text-gray-800 dark:text-gray-100">Mutual de Seguridad</h3>
                {puedeConfigurarMutual && (
                  <button
                    onClick={() => { setFormMutual(mutual?.mutualTasaPct != null ? { mutualNombre: mutual.mutualNombre || MUTUALES[0], mutualTasaPct: mutual.mutualTasaPct } : initialMutualForm); setMostrarFormMutual(true); }}
                    className="text-xs text-primary hover:underline"
                  >
                    {mutual?.mutualTasaPct != null ? 'Editar' : 'Configurar tasa real'}
                  </button>
                )}
              </div>
              {mutual?.mutualTasaPct != null ? (
                <p className="text-sm text-gray-700 dark:text-gray-300">{mutual.mutualNombre || 'Mutual'} — <strong>{mutual.mutualTasaPct}%</strong> (tasa real de esta empresa)</p>
              ) : (
                <p className="text-sm text-gray-500">
                  Usando el piso legal <strong>0,90%</strong> (Ley 16.744) — si esta empresa tiene una tasa adicional propia con su Mutual (según rubro o siniestralidad),
                  {puedeConfigurarMutual ? ' configúrala con el botón de arriba.' : ' pide a tu administrador que la configure.'}
                </p>
              )}
            </div>

            <div>
              <button type="button" onClick={() => setMostrarCuentasConfig(v => !v)} aria-expanded={mostrarCuentasConfig} className="flex items-center gap-2 text-sm font-semibold text-gray-800 dark:text-gray-100">
                Cuentas que se usan al contabilizar
                {mostrarCuentasConfig ? <ChevronUp size={16} className="text-gray-400" /> : <ChevronDown size={16} className="text-gray-400" />}
              </button>
        {mostrarCuentasConfig && (
          <div className="mt-3 space-y-2">
            <p className="text-xs text-gray-500 mb-2">
              Qué cuenta de tu plan de cuentas se usa por cada concepto al centralizar. Por defecto usa el código estándar
              {puedeConfigurarMutual ? ' — puedes cambiarla si tu plan de cuentas es distinto.' : '.'}
            </p>
            {cuentasConfig.length === 0 ? (
              <p className="text-sm text-gray-400 py-4 text-center">Cargando...</p>
            ) : (
              cuentasConfig.map(cc => (
                <div key={cc.concepto} className="flex items-center gap-3 py-2 border-b border-gray-100 last:border-0">
                  <div className="w-1/3 min-w-0">
                    <p className="text-sm text-gray-800 truncate">{cc.label}</p>
                    <p className="text-[10px] text-gray-400">Por defecto: {cc.codigoDefault}</p>
                  </div>
                  {puedeConfigurarMutual ? (
                    <div className="flex-1">
                      <SearchSelect
                        value={cc.cuentaId ?? ''}
                        onChange={(cuentaId) => guardarCuentaConcepto(cc.concepto, cuentaId)}
                        options={cuentasDisponibles.map(c => ({ value: c.id, label: `${c.codigo} — ${c.nombre}` }))}
                        placeholder="Buscar cuenta..."
                      />
                    </div>
                  ) : (
                    <p className="flex-1 text-sm text-gray-600">
                      {cc.cuentaCodigo ? `${cc.cuentaCodigo} — ${cc.cuentaNombre}` : <span className="text-amber-600">No existe en el plan de cuentas</span>}
                    </p>
                  )}
                  {cc.esPersonalizada && <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-blue-100 text-blue-700 flex-shrink-0">Personalizada</span>}
                  {guardandoConcepto === cc.concepto && <span className="text-[10px] text-gray-400 flex-shrink-0">Guardando...</span>}
                </div>
              ))
            )}
          </div>
        )}
            </div>
          </div>
        )}
      </Card>

      {/* Modal: nuevo/editar trabajador */}
      <Modal isOpen={mostrarFormTrabajador} onClose={() => { setMostrarFormTrabajador(false); setEditandoTrabajadorId(null); }} title={editandoTrabajadorId ? 'Editar Trabajador' : 'Nuevo Trabajador'} size="lg" closeOnBackdrop={false}
        footer={<>
          <Button variant="secondary" onClick={() => { setMostrarFormTrabajador(false); setEditandoTrabajadorId(null); }}>Cancelar</Button>
          <Button onClick={guardarTrabajador} disabled={guardandoTrabajador} icon={<Save size={16} />}>{guardandoTrabajador ? 'Guardando...' : 'Guardar'}</Button>
        </>}
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Input label="RUT" value={formTrabajador.rut} onChange={e => setFormTrabajador(f => ({ ...f, rut: e.target.value }))} placeholder="12.345.678-9" />
          <Input label="Cargo" value={formTrabajador.cargo} onChange={e => setFormTrabajador(f => ({ ...f, cargo: e.target.value }))} />
          <Input label="Nombres" value={formTrabajador.nombres} onChange={e => setFormTrabajador(f => ({ ...f, nombres: e.target.value }))} />
          <Input label="Apellidos" value={formTrabajador.apellidos} onChange={e => setFormTrabajador(f => ({ ...f, apellidos: e.target.value }))} />
          <Input label="Fecha de ingreso" type="date" value={formTrabajador.fechaIngreso} onChange={e => setFormTrabajador(f => ({ ...f, fechaIngreso: e.target.value }))} />
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">Tipo de contrato</label>
            <select value={formTrabajador.tipoContrato} onChange={e => setFormTrabajador(f => ({ ...f, tipoContrato: e.target.value }))} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm">
              <option value="indefinido">Indefinido</option>
              <option value="plazo_fijo">Plazo Fijo</option>
              <option value="por_obra">Por Obra/Faena</option>
            </select>
          </div>
          <Input label="Sueldo base ($)" type="number" value={formTrabajador.sueldoBase} onChange={e => setFormTrabajador(f => ({ ...f, sueldoBase: e.target.value }))} />
          <div className="grid grid-cols-2 gap-2">
            <Input label="Colación ($)" type="number" value={formTrabajador.colacion} onChange={e => setFormTrabajador(f => ({ ...f, colacion: Number(e.target.value) }))} />
            <Input label="Movilización ($)" type="number" value={formTrabajador.movilizacion} onChange={e => setFormTrabajador(f => ({ ...f, movilizacion: Number(e.target.value) }))} />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">AFP</label>
            <select
              value={formTrabajador.afp}
              onChange={e => {
                const afp = AFP_DATA.find(a => a.nombre === e.target.value);
                setFormTrabajador(f => ({
                  ...f,
                  afp: e.target.value,
                  tasaAfp: afp ? (afp.cotizaAfp ? (10 + afp.comisionFija) / 100 : 0) : f.tasaAfp,
                  // "Sin Afiliación AFP" es, en la práctica, un pensionado que no
                  // cotiza — si el usuario no había elegido ya una situación
                  // previsional más específica, se preselecciona para que el
                  // motor de cálculo (que decide el descuento de AFP solo por
                  // tipoTrabajadorPrevired, no por el nombre de la AFP) no
                  // termine igual descontando AFP.
                  tipoTrabajadorPrevired: afp && !afp.cotizaAfp && f.tipoTrabajadorPrevired === '0' ? '2' : f.tipoTrabajadorPrevired,
                }));
              }}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
            >
              {AFP_DATA.map(a => <option key={a.id} value={a.nombre}>{a.nombre}</option>)}
            </select>
          </div>
          <Input label="Tasa AFP (ej: 0.1144 = 11.44%)" type="number" step="0.0001" value={formTrabajador.tasaAfp} onChange={e => setFormTrabajador(f => ({ ...f, tasaAfp: Number(e.target.value) }))} />
          <div className="md:col-span-2 flex items-center gap-4">
            <label className="flex items-center gap-2 text-sm text-gray-700">
              <input type="radio" checked={formTrabajador.esFonasa} onChange={() => setFormTrabajador(f => ({ ...f, esFonasa: true }))} /> Fonasa (7%)
            </label>
            <label className="flex items-center gap-2 text-sm text-gray-700">
              <input type="radio" checked={!formTrabajador.esFonasa} onChange={() => setFormTrabajador(f => ({ ...f, esFonasa: false }))} /> Isapre
            </label>
          </div>
          {!formTrabajador.esFonasa && (
            <>
              <Input label="Nombre Isapre" value={formTrabajador.isapre} onChange={e => setFormTrabajador(f => ({ ...f, isapre: e.target.value }))} />
              <Input label="Plan pactado (UF)" type="number" step="0.01" value={formTrabajador.saludPactado} onChange={e => setFormTrabajador(f => ({ ...f, saludPactado: Number(e.target.value) }))} />
            </>
          )}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">Tramo asignación familiar</label>
            <select value={formTrabajador.tramoAsignacionFamiliar} onChange={e => setFormTrabajador(f => ({ ...f, tramoAsignacionFamiliar: e.target.value as 'A' | 'B' | 'C' | 'D' }))} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm">
              <option value="D">D — Sin derecho (renta sobre el tope)</option>
              <option value="A">A</option>
              <option value="B">B</option>
              <option value="C">C</option>
            </select>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <Input label="Cargas simples" type="number" min={0} value={formTrabajador.cargasSimples} onChange={e => setFormTrabajador(f => ({ ...f, cargasSimples: Number(e.target.value) }))} />
            <Input label="Maternales" type="number" min={0} value={formTrabajador.cargasMaternales} onChange={e => setFormTrabajador(f => ({ ...f, cargasMaternales: Number(e.target.value) }))} />
            <Input label="Inválidas" type="number" min={0} value={formTrabajador.cargasInvalidez} onChange={e => setFormTrabajador(f => ({ ...f, cargasInvalidez: Number(e.target.value) }))} />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">Situación previsional (Previred)</label>
            <select value={formTrabajador.tipoTrabajadorPrevired} onChange={e => setFormTrabajador(f => ({ ...f, tipoTrabajadorPrevired: e.target.value }))} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm">
              <option value="0">Cotiza normal</option>
              <option value="1">Pensionado y cotiza</option>
              <option value="2">Pensionado, no cotiza</option>
              <option value="8">Exento (mujer 60+/hombre 65+/extranjero)</option>
            </select>
          </div>
        </div>
      </Modal>

      {/* Modal: Mutual de Seguridad */}
      <Modal isOpen={mostrarFormMutual} onClose={() => setMostrarFormMutual(false)} title="Mutual de Seguridad" size="sm" closeOnBackdrop={false}
        footer={<>
          <Button variant="secondary" onClick={() => setMostrarFormMutual(false)}>Cancelar</Button>
          <Button onClick={guardarMutual} disabled={guardandoMutual} icon={<Save size={16} />}>{guardandoMutual ? 'Guardando...' : 'Guardar'}</Button>
        </>}
      >
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">Mutual afiliada</label>
            <select value={formMutual.mutualNombre} onChange={e => setFormMutual(f => ({ ...f, mutualNombre: e.target.value }))} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm">
              {MUTUALES.map(m => <option key={m} value={m}>{m}</option>)}
            </select>
          </div>
          <Input label="Tasa real (%) — piso legal + adicional propia" type="number" step="0.01" min={0.9} value={formMutual.mutualTasaPct} onChange={e => setFormMutual(f => ({ ...f, mutualTasaPct: Number(e.target.value) }))} />
          <p className="text-[11px] text-gray-400">El piso legal es 0,90% — pon el total que efectivamente cobra la Mutual a esta empresa (viene en su comunicación de tasa anual, o en la liquidación de cotizaciones que envían).</p>
        </div>
      </Modal>

      {/* Modal: historial de liquidaciones de un trabajador */}
      <Modal isOpen={!!historialTrabajador} onClose={() => setHistorialTrabajador(null)} title={`Historial — ${historialTrabajador?.nombres ?? ''} ${historialTrabajador?.apellidos ?? ''}`} size="md">
        {cargandoHistorial ? (
          <p className="text-sm text-gray-400 text-center py-6">Cargando...</p>
        ) : historialLiquidaciones.length === 0 ? (
          <p className="text-sm text-gray-400 text-center py-6">Este trabajador no tiene liquidaciones calculadas todavía.</p>
        ) : (
          <div className="divide-y divide-gray-100">
            {historialLiquidaciones.map(l => (
              <div key={l.id} className="py-3 flex items-center justify-between gap-3">
                <div>
                  <p className="font-medium text-gray-900">{l.periodo}</p>
                  <p className="text-xs text-gray-500">
                    Imponible {formatCurrency(l.totalImponible)} · Descuentos {formatCurrency(l.totalDescuentos)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`inline-flex items-center gap-1 text-xs px-2 py-1 rounded-full font-medium ${l.asientoId ? 'bg-blue-100 text-blue-700' : 'bg-emerald-100 text-emerald-700'}`}>
                    {l.asientoId && <CheckCircle2 size={12} />}
                    {formatCurrency(l.sueldoLiquido)}
                  </span>
                  {historialTrabajador && (
                    <button
                      type="button"
                      onClick={() => descargarPdf(historialTrabajador, l)}
                      title="Descargar PDF"
                      className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-700"
                    >
                      <FileDown size={15} />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}
