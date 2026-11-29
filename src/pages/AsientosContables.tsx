import React, { useEffect, useMemo, useState, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Search, Edit2, Trash2, CheckCircle, AlertCircle, Bookmark, BookmarkPlus, Copy, Undo2, Eye } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useGuardarAsiento } from '../hooks/useGuardarAsiento';
import { Card, Badge } from '../components/ui/Cards';
import { Button, Input, Select, SearchSelect, MontoInput, Textarea } from '../components/ui/FormElements';
import { Modal, ConfirmDialog } from '../components/ui/Modal';
import { AsientoContable, DetalleAsiento, PlantillaAsiento } from '../types';
import { formatCurrency, formatDate, generateId } from '../utils/calculos';
import { anioMesDe } from '../utils/periodo';
import { AsientoContableSchema, formatZodErrors } from '../utils/schemas';
import { corregirAsiento, reversarAsiento, updateAsientoEstado } from '../services/apiSync';
import { apiFetch } from '../services/httpClient';
import { useAppStore } from '../stores/appStore';
import { documentoDelMes, etiquetasDeSueldo, saldosPorDocumento,trabajadoresAuxiliares, TrabajadorAuxiliar } from '../utils/auxiliarTrabajador';
import { contabilizarEnLote } from '../utils/informes';

export default function AsientosContables() {
  const { state, dispatch, showToast, cambiarEstadoAsiento, eliminarAsiento } = useApp();
  const { guardar, guardando } = useGuardarAsiento();
  // El mismo id mientras el comprobante no se confirme: reintentar no lo duplica.
  const idNuevo = useRef<string | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const asientoIdEnlace = searchParams.get('asientoId');
  const modoEnlace = searchParams.get('modo');
  const [numeroBusqueda, setNumeroBusqueda] = useState('');
  const [glosaBusqueda, setGlosaBusqueda] = useState('');
  // Sin esto la lista mezclaba asientos de todos los años seguidos, sin
  // forma de acotar a un ejercicio. Se arma con los años que realmente
  // tienen asientos, e incluye siempre el año en curso.
  const anioActual = new Date().getFullYear();
  const aniosDisponibles = Array.from(
    new Set((state.asientos ?? []).map((a) => anioMesDe(a.fecha)?.anio ?? new Date(a.fecha).getFullYear()))
  ).sort((a, b) => b - a);
  if (!aniosDisponibles.includes(anioActual)) aniosDisponibles.unshift(anioActual);
  const [anioFiltro, setAnioFiltro] = useState(String(anioActual));
  const [mesFiltro, setMesFiltro] = useState(String(new Date().getMonth() + 1));
  const [estadoFiltro, setEstadoFiltro] = useState('todos');
  const [showModal, setShowModal] = useState(false);
  const [editingAsiento, setEditingAsiento] = useState<AsientoContable | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmAnularId, setConfirmAnularId] = useState<string | null>(null);
  const [anulando, setAnulando] = useState(false);
  const [seleccion, setSeleccion] = useState<string[]>([]);
  const [confirmarLote, setConfirmarLote] = useState(false);
  const [contabilizando, setContabilizando] = useState(false);
  const [reversoId, setReversoId] = useState<string | null>(null);
  const [motivoReverso, setMotivoReverso] = useState('');
  const [motivoCorreccion, setMotivoCorreccion] = useState('');
  const [guardandoCorreccion, setGuardandoCorreccion] = useState(false);
  const [asientoConsultado, setAsientoConsultado] = useState<AsientoContable | null>(null);

  const [formData, setFormData] = useState({
    fecha: new Date().toISOString().split('T')[0],
    glosa: '',
    detalles: [] as DetalleAsiento[],
  });

  const [nuevaLinea, setNuevaLinea] = useState({
    cuentaId: '',
    debe: 0,
    haber: 0,
    rutAuxiliar: '',
    nombreAuxiliar: '',
    documentoId: '',
  });
  // Id de la Entidad elegida en el SearchSelect (distinto del rut/nombre que
  // ya viajan en nuevaLinea, porque el SearchSelect trabaja con ids).
  const [entidadElegidaId, setEntidadElegidaId] = useState('');
  const [indiceLineaEditando, setIndiceLineaEditando] = useState<number | null>(null);

  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [showPlantillasModal, setShowPlantillasModal] = useState(false);
  const [showGuardarPlantillaModal, setShowGuardarPlantillaModal] = useState(false);
  const [nombrePlantilla, setNombrePlantilla] = useState('');

  const plantillas: PlantillaAsiento[] = state.plantillas ?? [];

  useEffect(() => {
    if (!asientoIdEnlace || asientoConsultado) return;
    const asiento = (state.asientos ?? []).find((a) => a.id === asientoIdEnlace);
    if (!asiento) return;
    setAnioFiltro(String(anioMesDe(asiento.fecha)?.anio ?? new Date(asiento.fecha).getFullYear()));
    if (modoEnlace === 'editar') abrirModalEditar(asiento);
    else setAsientoConsultado(asiento);
  }, [asientoIdEnlace, modoEnlace, asientoConsultado, state.asientos]);

  // "Ver comprobantes" del panel de inicio llega con ?estado=pendiente: se
  // muestran los de todos los meses, no solo los del mes en curso.
  const estadoEnlace = searchParams.get('estado');
  useEffect(() => {
    if (estadoEnlace !== 'pendiente') return;
    setEstadoFiltro('pendiente');
    setAnioFiltro('todos');
    setMesFiltro('todos');
    const siguientes = new URLSearchParams(searchParams);
    siguientes.delete('estado');
    setSearchParams(siguientes, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estadoEnlace]);

  const verTodos = () => {
    setAnioFiltro('todos');
    setMesFiltro('todos');
    setEstadoFiltro('todos');
    setNumeroBusqueda('');
    setGlosaBusqueda('');
  };

  // "Registrar pago" en Remuneraciones llega con ?nuevo=1.
  const pideNuevo = searchParams.get('nuevo') === '1';
  useEffect(() => {
    if (!pideNuevo) return;
    abrirModalNuevo();
    const siguientes = new URLSearchParams(searchParams);
    siguientes.delete('nuevo');
    setSearchParams(siguientes, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pideNuevo]);

  const cerrarConsulta = () => {
    setAsientoConsultado(null);
    const siguientes = new URLSearchParams(searchParams);
    siguientes.delete('asientoId');
    siguientes.delete('modo');
    setSearchParams(siguientes, { replace: true });
  };

  const cerrarModalEdicion = () => {
    idNuevo.current = null;
    setShowModal(false);
    const siguientes = new URLSearchParams(searchParams);
    siguientes.delete('asientoId');
    siguientes.delete('modo');
    setSearchParams(siguientes, { replace: true });
  };

  // Filtrar asientos
  const asientosFiltrados = (state.asientos ?? []).filter((a) => {
    const periodo = anioMesDe(a.fecha); // por texto: new Date() corre el dia 1 al mes anterior
    const coincideAnio = anioFiltro === 'todos' || String(periodo?.anio) === anioFiltro;
    const coincideEstado = estadoFiltro === 'todos' || a.estado === estadoFiltro;
    const coincideMes = mesFiltro === 'todos' || String(periodo?.mes) === mesFiltro;
    const coincideNumero = numeroBusqueda === '' || a.numero.toString().includes(numeroBusqueda.trim());
    const coincideGlosa = glosaBusqueda === '' || a.glosa.toLowerCase().includes(glosaBusqueda.trim().toLowerCase());
    return coincideAnio && coincideMes && coincideEstado && coincideNumero && coincideGlosa;
  });

  // Solo se contabiliza lo marcado que ademas esta a la vista con los filtros.
  const pendientesVisibles = asientosFiltrados.filter((a) => a.estado === 'pendiente');
  const seleccionados = pendientesVisibles.filter((a) => seleccion.includes(a.id));
  const todosMarcados = pendientesVisibles.length > 0 && seleccionados.length === pendientesVisibles.length;

  // Cuentas disponibles como options para Select
  const cuentasDisponibles = (state.cuentas ?? []).filter((c) => c.permiteMovimiento);
  const cuentasOptions = [
    { value: '', label: 'Seleccionar cuenta...' },
    ...cuentasDisponibles.map((c) => ({ value: c.id, label: `${c.codigo} - ${c.nombre}` })),
  ];

  const cuentaNuevaLinea = state.cuentas.find((c) => c.id === nuevaLinea.cuentaId);
  const esCuentaTrabajador = cuentaNuevaLinea?.tipoAuxiliar === 'trabajador';

  // Los trabajadores no son entidades: se toman de los comprobantes y, si el
  // usuario tiene acceso a Remuneraciones, tambien de la nomina.
  const empresaId = useAppStore((s) => s.empresaActiva?.id ?? null);
  const [nomina, setNomina] = useState<TrabajadorAuxiliar[]>([]);
  useEffect(() => {
    setNomina([]);
    if (!empresaId || !esCuentaTrabajador) return;
    let cancelado = false;
    type Fila = { rut: string; nombres: string; apellidos: string };
    apiFetch<Fila[] | { data: Fila[] }>(`/api/trabajadores?empresaId=${encodeURIComponent(empresaId)}&limit=500`)
      .then((r) => {
        if (!cancelado) setNomina((Array.isArray(r) ? r : r.data).map((t) => ({ rut: t.rut, nombre: `${t.nombres} ${t.apellidos}` })));
      })
      .catch(() => { /* sin acceso a Remuneraciones: bastan los comprobantes */ });
    return () => { cancelado = true; };
  }, [empresaId, esCuentaTrabajador]);

  const trabajadores = useMemo(
    () => (esCuentaTrabajador ? trabajadoresAuxiliares(state.asientos ?? [], state.cuentas, nomina) : []),
    [esCuentaTrabajador, state.asientos, state.cuentas, nomina],
  );

  // Entidades que calzan con el tipo de auxiliar de la cuenta elegida
  // (Clientes -> tipo cliente, Proveedores -> proveedor, Honorarios -> honorario).
  const entidadesParaAuxiliar = useMemo(() => {
    if (!cuentaNuevaLinea?.tipoAuxiliar) return [];
    return (state.entidades ?? []).filter(
      (e) => e.tipo === cuentaNuevaLinea.tipoAuxiliar || e.tipo === 'ambos'
    );
  }, [state.entidades, cuentaNuevaLinea?.tipoAuxiliar]);

  // En cuentas de trabajador el valor de cada opcion es el RUT.
  const entidadesOptions = [
    { value: '', label: 'Buscar por RUT o nombre...' },
    ...(esCuentaTrabajador
      ? trabajadores.map((t) => ({ value: t.rut, label: `${t.rut} — ${t.nombre}` }))
      : entidadesParaAuxiliar.map((e) => ({ value: e.id, label: `${e.rut} — ${e.razonSocial}` }))),
  ];

  // Etiqueta legible por documentoId (factura/boleta/honorario), para mostrar
  // el pendiente por documento sin exponer el id crudo.
  const etiquetaPorDocumentoId = useMemo(() => {
    const mapa = new Map<string, { label: string; total: number }>();
    (state.documentos ?? []).forEach((d) => {
      if (d.id) mapa.set(d.id, { label: `${d.tipo} N° ${d.numero}`, total: d.total });
    });
    (state.honorarios ?? []).forEach((h) => {
      mapa.set(h.id, { label: `Honorarios ${h.periodo}`, total: h.montoLiquido });
    });
    etiquetasDeSueldo(state.asientos ?? []).forEach((label, id) => mapa.set(id, { label, total: 0 }));
    return mapa;
  }, [state.documentos, state.honorarios, state.asientos]);

  // Saldo pendiente por (rutAuxiliar, documentoId): recorre las líneas vigentes
  // de todos los años (la factura o el sueldo pudo registrarse en un período y
  // el pago llegar en otro). En cuentas de trabajador se mira solo la elegida,
  // porque el sueldo por pagar y los anticipos son obligaciones distintas.
  const saldosPendientes = useMemo(
    () => saldosPorDocumento(state.asientos ?? [], state.cuentas, esCuentaTrabajador ? nuevaLinea.cuentaId : undefined),
    [state.asientos, state.cuentas, esCuentaTrabajador, nuevaLinea.cuentaId],
  );

  const pendientesDe = (rut: string) => {
    if (!rut) return [];
    const resultado: { documentoId: string; label: string; saldo: number }[] = [];
    saldosPendientes.forEach((saldo, key) => {
      const [rutDoc, documentoId] = key.split('|');
      if (rutDoc !== rut || Math.abs(saldo) < 1) return;
      const info = etiquetaPorDocumentoId.get(documentoId);
      resultado.push({ documentoId, label: info?.label ?? documentoId, saldo });
    });
    return esCuentaTrabajador ? resultado.sort((a, b) => a.label.localeCompare(b.label)) : resultado;
  };
  const documentosPendientesDelRut = pendientesDe(nuevaLinea.rutAuxiliar);
  const faltaSueldoDelMes = esCuentaTrabajador && !!nuevaLinea.rutAuxiliar && !nuevaLinea.documentoId
    && !documentoDelMes(documentosPendientesDelRut, formData.fecha);

  const documentosPendientesOptions = [
    { value: '', label: documentosPendientesDelRut.length === 0 ? 'Sin documentos pendientes' : 'Seleccionar documento...' },
    ...documentosPendientesDelRut.map((d) => ({ value: d.documentoId, label: `${d.label} — pendiente ${formatCurrency(Math.abs(d.saldo))}` })),
  ];

  const seleccionarEntidadAuxiliar = (entidadId: string) => {
    setEntidadElegidaId(entidadId);
    const entidad = entidadesParaAuxiliar.find((e) => e.id === entidadId);
    const trabajador = trabajadores.find((t) => t.rut === entidadId);
    const rutAuxiliar = trabajador?.rut ?? entidad?.rut ?? '';
    const nombreAuxiliar = trabajador?.nombre ?? entidad?.razonSocial ?? '';
    setNuevaLinea((prev) => {
      const linea = { ...prev, rutAuxiliar, nombreAuxiliar };
      return esCuentaTrabajador ? proponerMes(linea, formData.fecha) : { ...linea, documentoId: '' };
    });
  };

  // Linea con el documento elegido y su saldo en el lado que lo cierra.
  const conDocumento = (linea: typeof nuevaLinea, doc: { documentoId: string; saldo: number }) => {
    const monto = Math.abs(doc.saldo);
    // saldo>0 = pendiente en el sentido normal de la cuenta (deudora sigue
    // debiendo / acreedora sigue debiendose). Para cerrarlo hay que ir al
    // lado contrario al que la aumenta segun su naturaleza — invertido si
    // el saldo es negativo (sobrepago o nota de credito que dejo a favor).
    const esAcreedora = cuentaNuevaLinea?.naturaleza === 'acreedora';
    const enDebe = (doc.saldo > 0) === esAcreedora;
    return { ...linea, documentoId: doc.documentoId, debe: enDebe ? monto : 0, haber: enDebe ? 0 : monto };
  };

  // En cuentas de trabajador se propone solo el mes del comprobante, nunca el
  // acumulado. Sin pendiente ese mes se quita el monto que venia de otro mes.
  const proponerMes = (linea: typeof nuevaLinea, fecha: string) => {
    const doc = documentoDelMes(pendientesDe(linea.rutAuxiliar), fecha);
    if (doc) return conDocumento(linea, doc);
    return linea.documentoId ? { ...linea, documentoId: '', debe: 0, haber: 0 } : linea;
  };

  const cambiarFecha = (fecha: string) => {
    setFormData({ ...formData, fecha });
    if (esCuentaTrabajador && nuevaLinea.rutAuxiliar && indiceLineaEditando === null) {
      setNuevaLinea((prev) => proponerMes(prev, fecha));
    }
  };

  const seleccionarDocumentoAuxiliar = (documentoId: string) => {
    const doc = documentosPendientesDelRut.find((d) => d.documentoId === documentoId);
    setNuevaLinea((prev) => (doc ? conDocumento(prev, doc) : { ...prev, documentoId: '' }));
  };

  const abrirModalNuevo = () => {
    setEditingAsiento(null);
    setFormData({
      fecha: new Date().toISOString().split('T')[0],
      glosa: '',
      detalles: [],
    });
    setNuevaLinea({ cuentaId: '', debe: 0, haber: 0, rutAuxiliar: '', nombreAuxiliar: '', documentoId: '' });
    setEntidadElegidaId('');
    setIndiceLineaEditando(null);
    setFormErrors({});
    setShowModal(true);
  };

  const abrirModalEditar = (asiento: AsientoContable) => {
    setEditingAsiento(asiento);
    setFormData({
      fecha: asiento.fecha,
      glosa: asiento.glosa,
      detalles: [...asiento.detalles],
    });
    setNuevaLinea({ cuentaId: '', debe: 0, haber: 0, rutAuxiliar: '', nombreAuxiliar: '', documentoId: '' });
    setEntidadElegidaId('');
    setIndiceLineaEditando(null);
    setFormErrors({});
    setShowModal(true);
  };

  const agregarLinea = () => {
    if (!nuevaLinea.cuentaId) {
      showToast('error', 'Error', 'Seleccione una cuenta');
      return;
    }
    if (nuevaLinea.debe === 0 && nuevaLinea.haber === 0) {
      showToast('error', 'Error', 'Ingrese monto en debe o haber');
      return;
    }
    if (nuevaLinea.debe > 0 && nuevaLinea.haber > 0) {
      showToast('error', 'Error', 'No puede ingresar monto en ambos lados');
      return;
    }

    const cuenta = state.cuentas.find((c) => c.id === nuevaLinea.cuentaId);
    if (!cuenta) return;

    if (cuenta.requiereAuxiliar && !nuevaLinea.rutAuxiliar) {
      showToast('error', 'Error', `Seleccione el ${cuenta.tipoAuxiliar === 'proveedor' ? 'proveedor' : cuenta.tipoAuxiliar === 'honorario' ? 'prestador' : cuenta.tipoAuxiliar === 'trabajador' ? 'trabajador' : 'cliente'} de esta línea`);
      return;
    }

    const linea: DetalleAsiento = {
      cuentaId: cuenta.id,
      cuentaCodigo: cuenta.codigo,
      cuentaNombre: cuenta.nombre,
      debe: nuevaLinea.debe,
      haber: nuevaLinea.haber,
      ...(cuenta.requiereAuxiliar ? {
        rutAuxiliar: nuevaLinea.rutAuxiliar,
        nombreAuxiliar: nuevaLinea.nombreAuxiliar,
        documentoId: nuevaLinea.documentoId || undefined,
      } : {}),
    };

    const nuevosDetalles = [...formData.detalles];
    if (indiceLineaEditando === null) nuevosDetalles.push(linea);
    else nuevosDetalles[indiceLineaEditando] = linea;
    setFormData({ ...formData, detalles: nuevosDetalles });
    setNuevaLinea({ cuentaId: '', debe: 0, haber: 0, rutAuxiliar: '', nombreAuxiliar: '', documentoId: '' });
    setEntidadElegidaId('');
    setIndiceLineaEditando(null);
  };

  const editarLinea = (index: number) => {
    const detalle = formData.detalles[index];
    if (!detalle) return;
    const entidad = (state.entidades ?? []).find(e =>
      e.rut.replace(/[^0-9kK]/g, '').toUpperCase() === (detalle.rutAuxiliar ?? '').replace(/[^0-9kK]/g, '').toUpperCase()
    );
    setNuevaLinea({
      cuentaId: detalle.cuentaId,
      debe: detalle.debe,
      haber: detalle.haber,
      rutAuxiliar: detalle.rutAuxiliar ?? '',
      nombreAuxiliar: detalle.nombreAuxiliar ?? '',
      documentoId: detalle.documentoId ?? '',
    });
    const deTrabajador = state.cuentas.find((c) => c.id === detalle.cuentaId)?.tipoAuxiliar === 'trabajador';
    setEntidadElegidaId((deTrabajador ? detalle.rutAuxiliar : entidad?.id) ?? '');
    setIndiceLineaEditando(index);
  };

  const eliminarLinea = (index: number) => {
    const nuevosDetalles = [...formData.detalles];
    nuevosDetalles.splice(index, 1);
    setFormData({ ...formData, detalles: nuevosDetalles });
    if (indiceLineaEditando === index) {
      setIndiceLineaEditando(null);
      setNuevaLinea({ cuentaId: '', debe: 0, haber: 0, rutAuxiliar: '', nombreAuxiliar: '', documentoId: '' });
      setEntidadElegidaId('');
    }
  };

  const totales = {
    debe: formData.detalles.reduce((sum, d) => sum + d.debe, 0),
    haber: formData.detalles.reduce((sum, d) => sum + d.haber, 0),
  };

  // El backend permite únicamente una tolerancia de centavos. Mantener la
  // misma regla aquí evita que el usuario pueda guardar un comprobante con
  // una diferencia de $1 o $0,50 para descubrir el error recién después.
  const diferencia = Math.round((totales.debe - totales.haber) * 100) / 100;
  const balanceado = Math.abs(diferencia) <= 0.01;

  // Guardar contabiliza. El borrador es la excepcion y se pide aparte.
  const handleSubmit = async (comoBorrador = false) => {
    const result = AsientoContableSchema.safeParse({
      fecha: formData.fecha,
      descripcion: formData.glosa,
      detalles: formData.detalles,
    });

    if (!result.success) {
      const errors = formatZodErrors(result.error);
      setFormErrors(errors);
      const firstMsg = result.error.issues[0]?.message ?? 'Corrija los errores del formulario';
      showToast('error', 'Formulario inválido', firstMsg);
      return;
    }

    if (formData.detalles.length < 2) {
      showToast('error', 'Comprobante incompleto', 'Agregue al menos dos líneas contables.');
      return;
    }
    if (!balanceado) {
      showToast('error', 'Comprobante descuadrado', `La diferencia es ${formatCurrency(diferencia)}. Ajuste las líneas antes de guardar.`);
      return;
    }

    setFormErrors({});

    const nuevoAsiento: AsientoContable = {
      id: editingAsiento?.id || (idNuevo.current ??= generateId()),
      fecha: formData.fecha,
      numero: editingAsiento?.numero || state.numeroAsiento,
      glosa: formData.glosa,
      detalles: formData.detalles,
      totalDebe: totales.debe,
      totalHaber: totales.haber,
      estado: comoBorrador ? 'pendiente' : 'contabilizado',
    };

    if (editingAsiento?.estado === 'contabilizado') {
      if (motivoCorreccion.trim().length < 3) {
        showToast('error', 'Motivo requerido', 'Indique por qué se corrige el comprobante contabilizado.');
        return;
      }
      try {
        setGuardandoCorreccion(true);
        await corregirAsiento(editingAsiento.id, nuevoAsiento, motivoCorreccion.trim());
        showToast('success', 'Comprobante corregido', 'Se generaron el reverso y el nuevo comprobante corregido.');
        cerrarModalEdicion(); setMotivoCorreccion('');
        window.dispatchEvent(new Event('scc:login'));
      } catch (e) {
        showToast('error', 'No se pudo corregir', e instanceof Error ? e.message : 'Error inesperado');
      } finally {
        setGuardandoCorreccion(false);
      }
      return;
    }

    const guardado = await guardar(nuevoAsiento, ({ numero }) => comoBorrador
      ? [`Borrador #${numero} guardado`, 'Queda pendiente: no entra en los libros ni informes.']
      : [`Comprobante #${numero} contabilizado`, 'Ya figura en los libros e informes.']);
    // Si falla, el formulario queda abierto con lo escrito.
    if (guardado) cerrarModalEdicion();
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteId) return;
    const id = confirmDeleteId;
    setConfirmDeleteId(null);
    try {
      await eliminarAsiento(id);
      showToast('success', 'Éxito', 'Asiento eliminado');
    } catch (e) {
      showToast('error', 'No se pudo eliminar', e instanceof Error ? e.message : 'Error inesperado');
    }
  };

  const contabilizarUno = async (asiento: AsientoContable) => {
    try {
      await cambiarEstadoAsiento(asiento.id, 'contabilizado');
      showToast('success', 'Comprobante contabilizado', `Asiento #${asiento.numero}`);
    } catch (e) {
      showToast('error', `El asiento #${asiento.numero} sigue pendiente`, e instanceof Error ? e.message : 'Error inesperado');
    }
  };

  // La anulación se confirma con el servidor ANTES de mostrar el éxito. Antes la
  // pantalla se actualizaba al tiro y el guardado corría de fondo: si fallaba, o
  // si la página se recargaba en ese instante, la anulación "desaparecía" sin
  // aviso claro.
  const handleConfirmAnular = async () => {
    if (!confirmAnularId || anulando) return;
    const asiento = state.asientos.find(a => a.id === confirmAnularId);
    if (!asiento) return;
    setAnulando(true);
    try {
      await updateAsientoEstado(asiento.id, 'anulado');
      showToast('success', 'Comprobante anulado', `El asiento #${asiento.numero} quedó fuera de los informes activos y conserva su historial.`);
      setConfirmAnularId(null);
      // Recarga desde el servidor: la pantalla muestra lo que realmente quedó guardado.
      window.dispatchEvent(new Event('scc:login'));
    } catch (e) {
      showToast('error', 'No se pudo anular', e instanceof Error ? e.message : 'Error inesperado');
    } finally {
      setAnulando(false);
    }
  };

  const contabilizarSeleccionados = async () => {
    if (contabilizando || seleccionados.length === 0) return;
    setContabilizando(true);
    const { hechos, fallidos } = await contabilizarEnLote(seleccionados, (id) => updateAsientoEstado(id, 'contabilizado'));
    if (hechos > 0) showToast('success', 'Comprobantes contabilizados', `${hechos} de ${seleccionados.length} quedaron contabilizados.`);
    if (fallidos.length > 0) showToast('error', `Quedaron pendientes: ${fallidos.map((f) => `#${f.numero}`).join(', ')}`, fallidos[0].motivo);
    setContabilizando(false);
    setConfirmarLote(false);
    setSeleccion([]);
    // Recarga desde el servidor: la pantalla muestra lo que realmente quedó guardado.
    window.dispatchEvent(new Event('scc:login'));
  };

  const confirmarReverso = async () => {
    if (!reversoId || motivoReverso.trim().length < 3) return;
    try {
      await reversarAsiento(reversoId, new Date().toISOString().slice(0, 10), motivoReverso.trim());
      showToast('success', 'Reverso generado', 'El comprobante inverso quedó contabilizado y relacionado con el original.');
      setReversoId(null); setMotivoReverso('');
      window.dispatchEvent(new Event('scc:login'));
    } catch (e) { showToast('error', 'No se pudo reversar', e instanceof Error ? e.message : 'Error inesperado'); }
  };

  // ── Plantillas ──────────────────────────────────────────
  const aplicarPlantilla = (plantilla: PlantillaAsiento) => {
    setFormData({
      fecha: new Date().toISOString().split('T')[0],
      glosa: plantilla.glosa,
      detalles: plantilla.detalles.map(d => ({
        cuentaId: d.cuentaId,
        cuentaCodigo: d.cuentaCodigo,
        cuentaNombre: d.cuentaNombre,
        debe: d.debe,
        haber: d.haber,
      })),
    });
    dispatch({ type: 'INCREMENT_USO_PLANTILLA', payload: plantilla.id });
    setShowPlantillasModal(false);
    showToast('success', 'Plantilla aplicada', plantilla.nombre);
  };

  const guardarComoPlantilla = () => {
    if (!nombrePlantilla.trim()) { showToast('error', 'Error', 'Ingresa un nombre'); return; }
    if (formData.detalles.length === 0) { showToast('error', 'Error', 'El asiento no tiene líneas'); return; }
    const plantilla: PlantillaAsiento = {
      id: generateId(),
      nombre: nombrePlantilla.trim(),
      glosa: formData.glosa,
      detalles: formData.detalles.map(d => ({
        cuentaId: d.cuentaId,
        cuentaCodigo: d.cuentaCodigo,
        cuentaNombre: d.cuentaNombre,
        debe: d.debe,
        haber: d.haber,
      })),
      creadoEn: new Date().toISOString(),
      usosCount: 0,
    };
    dispatch({ type: 'ADD_PLANTILLA', payload: plantilla });
    showToast('success', 'Plantilla guardada', nombrePlantilla.trim());
    setShowGuardarPlantillaModal(false);
    setNombrePlantilla('');
  };

  const clonarAsiento = (asiento: AsientoContable) => {
    setEditingAsiento(null);
    setFormData({
      fecha: new Date().toISOString().split('T')[0],
      glosa: `Copia — ${asiento.glosa}`,
      detalles: [...asiento.detalles],
    });
    setFormErrors({});
    setShowModal(true);
  };
  // ────────────────────────────────────────────────────────

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">Asientos Contables</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">Registro de movimientos contables</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" icon={<Bookmark size={15} />} onClick={() => setShowPlantillasModal(true)}>
            Plantillas {plantillas.length > 0 && <span className="ml-1 bg-primary text-white text-xs rounded-full px-1.5 py-0.5">{plantillas.length}</span>}
          </Button>
          <Button icon={<Plus size={16} />} onClick={abrirModalNuevo}>
            Nuevo Asiento
          </Button>
        </div>
      </div>

      {/* Filtros */}
      <Card padding="sm">
        <div className="grid gap-3 md:grid-cols-[140px_1fr_190px_120px_170px]">
          <div>
            <Input
              label="N° comprobante"
              placeholder="Ej.: 125"
              value={numeroBusqueda}
              onChange={(e) => setNumeroBusqueda(e.target.value.replace(/\D/g, ''))}
              leftIcon={<Search size={16} />}
            />
          </div>
          <div>
            <Input label="Glosa" placeholder="Buscar texto de la glosa..." value={glosaBusqueda} onChange={(e) => setGlosaBusqueda(e.target.value)} leftIcon={<Search size={16} />} />
          </div>
          <div>
            <Select label="Mes" value={mesFiltro} onChange={(e) => setMesFiltro(e.target.value)} options={[{ value: 'todos', label: 'Todos los meses' }, ...['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'].map((label, i) => ({ value: String(i + 1), label }))]} />
          </div>
          <div>
            <Select
              label="Año"
              value={anioFiltro}
              onChange={(e) => setAnioFiltro(e.target.value)}
              options={[{ value: 'todos', label: 'Todos' }, ...aniosDisponibles.map((a) => ({ value: String(a), label: String(a) }))]}
            />
          </div>
          <div>
            <Select
              label="Estado"
              value={estadoFiltro}
              onChange={(e) => setEstadoFiltro(e.target.value)}
              options={[{ value: 'todos', label: 'Todos' }, { value: 'pendiente', label: 'Pendientes' }, { value: 'contabilizado', label: 'Contabilizados' }, { value: 'anulado', label: 'Anulados' }]}
            />
          </div>
        </div>
        {(numeroBusqueda || glosaBusqueda || estadoFiltro !== 'todos') && (
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-2">
            {asientosFiltrados.length} comprobante{asientosFiltrados.length !== 1 ? 's' : ''} encontrado{asientosFiltrados.length !== 1 ? 's' : ''}
          </p>
        )}
      </Card>

      {/* Lista */}
      <Card padding="none">
        {pendientesVisibles.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 px-4 py-3 dark:border-gray-700">
            <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-gray-700 dark:text-gray-300">
              <input
                type="checkbox"
                className="h-4 w-4"
                checked={todosMarcados}
                onChange={() => setSeleccion(todosMarcados ? [] : pendientesVisibles.map((a) => a.id))}
              />
              Seleccionar {pendientesVisibles.length === 1 ? 'el pendiente' : `los ${pendientesVisibles.length} pendientes`} de la lista
            </label>
            <Button size="sm" icon={<CheckCircle size={15} />} disabled={seleccionados.length === 0} onClick={() => setConfirmarLote(true)}>
              Contabilizar seleccionados ({seleccionados.length})
            </Button>
          </div>
        )}
        <div className="overflow-x-auto overflow-y-auto max-h-[70vh]">
        <table className="w-full table-modern">
          <thead className="sticky top-0 z-10 bg-white dark:bg-gray-800">
            <tr>
              <th>N°</th>
              <th>Fecha</th>
              <th>Glosa</th>
              <th className="text-right">Debe</th>
              <th className="text-right">Haber</th>
              <th className="text-center">Estado</th>
              <th className="text-center">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {asientosFiltrados.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-16 text-center">
                  <div className="flex flex-col items-center gap-3">
                    <div className="w-12 h-12 rounded-full bg-gray-100 dark:bg-gray-800 flex items-center justify-center">
                      <CheckCircle size={22} className="text-gray-300 dark:text-gray-600" />
                    </div>
                    {(state.asientos ?? []).length > 0 ? (
                      <>
                        <p className="text-sm font-medium text-gray-500 dark:text-gray-400">No hay comprobantes con estos filtros</p>
                        <Button size="sm" variant="secondary" onClick={verTodos}>Ver todos los meses</Button>
                      </>
                    ) : (
                      <>
                        <p className="text-sm font-medium text-gray-500 dark:text-gray-400">No hay asientos registrados</p>
                        <Button size="sm" onClick={abrirModalNuevo}>Crear primer asiento</Button>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ) : (
              asientosFiltrados.map((asiento) => (
                <tr key={asiento.id} className="odd:bg-gray-50/50 dark:odd:bg-gray-800/30 hover:bg-blue-50 dark:hover:bg-gray-700/50">
                  <td className="whitespace-nowrap px-4 py-3 text-sm font-data font-medium text-gray-900 dark:text-gray-100">
                    {pendientesVisibles.length > 0 && (
                      <input
                        type="checkbox"
                        className={`mr-2 h-4 w-4 align-middle ${asiento.estado === 'pendiente' ? '' : 'invisible'}`}
                        disabled={asiento.estado !== 'pendiente'}
                        checked={asiento.estado === 'pendiente' && seleccion.includes(asiento.id)}
                        onChange={(e) => setSeleccion((s) => (e.target.checked ? [...s, asiento.id] : s.filter((id) => id !== asiento.id)))}
                        aria-label={`Seleccionar asiento #${asiento.numero}`}
                      />
                    )}
                    #{asiento.numero}
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-600 dark:text-gray-300">
                    {formatDate(asiento.fecha)}
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-900 dark:text-gray-100">{asiento.glosa}</td>
                  <td className="px-4 py-3 text-sm text-right font-data text-gray-900 dark:text-gray-100">
                    {formatCurrency(asiento.totalDebe)}
                  </td>
                  <td className="px-4 py-3 text-sm text-right font-data text-gray-900 dark:text-gray-100">
                    {formatCurrency(asiento.totalHaber)}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <Badge
                      variant={asiento.estado === 'contabilizado' ? 'success' : asiento.estado === 'anulado' ? 'danger' : 'warning'}
                      dot
                    >
                      {asiento.estado === 'contabilizado' ? 'Contabilizado' : asiento.estado === 'anulado' ? 'Anulado' : 'Pendiente'}
                    </Badge>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-center gap-1">
                      <button
                        onClick={() => setAsientoConsultado(asiento)}
                        className="p-2 text-gray-400 dark:text-gray-500 hover:text-primary dark:hover:text-blue-400 hover:bg-primary/10 rounded-lg transition-[background-color,color] duration-150"
                        title="Ver comprobante"
                        aria-label={`Ver asiento #${asiento.numero}`}
                      >
                        <Eye size={16} />
                      </button>
                      <button
                        onClick={() => abrirModalEditar(asiento)}
                        disabled={asiento.estado === 'anulado'}
                        className="p-2 text-gray-400 dark:text-gray-500 hover:text-primary dark:hover:text-blue-400 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg
                          transition-[background-color,color] duration-150 active:scale-[0.95]"
                        title={asiento.estado === 'contabilizado' ? 'Corregir mediante reverso automático' : 'Editar comprobante'}
                        aria-label={`${asiento.estado === 'contabilizado' ? 'Corregir' : 'Editar'} asiento #${asiento.numero}`}
                      >
                        <Edit2 size={16} />
                      </button>
                      <button
                        onClick={() => clonarAsiento(asiento)}
                        className="p-2 text-gray-400 dark:text-gray-500 hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 rounded-lg
                          transition-[background-color,color] duration-150 active:scale-[0.95]"
                        title="Clonar asiento"
                        aria-label={`Clonar asiento #${asiento.numero}`}
                      >
                        <Copy size={16} />
                      </button>
                      {asiento.estado === 'pendiente' && (
                        <button
                          onClick={() => contabilizarUno(asiento)}
                          className="p-2 text-gray-400 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 rounded-lg transition-[background-color,color] duration-150"
                          title="Contabilizar y bloquear"
                          aria-label={`Contabilizar asiento #${asiento.numero}`}
                        >
                          <CheckCircle size={16} />
                        </button>
                      )}
                      {asiento.estado === 'contabilizado' && !asiento.tipo?.startsWith('reverso:') && (
                        <button onClick={() => setReversoId(asiento.id)} className="p-2 text-gray-400 hover:text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/40 rounded-lg" title="Generar reverso"><Undo2 size={16} /></button>
                      )}
                      <button
                        onClick={() => asiento.estado === 'pendiente' ? setConfirmDeleteId(asiento.id) : setConfirmAnularId(asiento.id)}
                        disabled={asiento.estado === 'anulado'}
                        className="p-2 text-gray-400 dark:text-gray-500 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg
                          transition-[background-color,color] duration-150 active:scale-[0.95]"
                        title={asiento.estado === 'pendiente' ? 'Eliminar comprobante' : asiento.estado === 'anulado' ? 'Comprobante anulado' : 'Anular comprobante contabilizado'}
                        aria-label={`${asiento.estado === 'pendiente' ? 'Eliminar' : 'Anular'} asiento #${asiento.numero}`}
                      >
                        {asiento.estado === 'pendiente' ? <Trash2 size={16} /> : <AlertCircle size={16} />}
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        </div>
      </Card>

      <Modal
        isOpen={!!asientoConsultado}
        onClose={cerrarConsulta}
        title={asientoConsultado ? `Comprobante contable #${asientoConsultado.numero}` : 'Comprobante contable'}
        size="xl"
        footer={<Button variant="secondary" onClick={cerrarConsulta}>Cerrar</Button>}
      >
        {asientoConsultado && (
          <div className="space-y-5">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-lg bg-gray-50 p-3 dark:bg-gray-800"><p className="text-xs text-gray-500">Fecha</p><p className="font-semibold">{formatDate(asientoConsultado.fecha)}</p></div>
              <div className="rounded-lg bg-gray-50 p-3 dark:bg-gray-800"><p className="text-xs text-gray-500">Estado</p><Badge variant={asientoConsultado.estado === 'contabilizado' ? 'success' : asientoConsultado.estado === 'anulado' ? 'danger' : 'warning'}>{asientoConsultado.estado}</Badge></div>
              <div className="rounded-lg bg-gray-50 p-3 dark:bg-gray-800"><p className="text-xs text-gray-500">Origen</p><p className="font-semibold">{asientoConsultado.tipo || 'Manual'}</p></div>
            </div>
            <div><p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Glosa</p><p className="mt-1 text-gray-900 dark:text-gray-100">{asientoConsultado.glosa}</p></div>
            <div className="overflow-x-auto rounded-lg border border-gray-200 dark:border-gray-700">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 dark:bg-gray-800"><tr><th className="px-3 py-2 text-left">Cuenta y auxiliar</th><th className="px-3 py-2 text-right">Debe</th><th className="px-3 py-2 text-right">Haber</th></tr></thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                  {asientoConsultado.detalles.map((detalle, index) => (
                    <tr key={detalle.id || index}>
                      <td className="px-3 py-3"><span className="font-data text-xs text-gray-500">{detalle.cuentaCodigo}</span><span className="ml-2 font-medium">{detalle.cuentaNombre}</span>{detalle.rutAuxiliar && <span className="mt-1 block text-xs text-primary">{detalle.rutAuxiliar} — {detalle.nombreAuxiliar || 'Sin nombre'}{detalle.documentoId ? ` · ${etiquetaPorDocumentoId.get(detalle.documentoId)?.label || 'Documento asociado'}` : ''}</span>}</td>
                      <td className="px-3 py-3 text-right font-data">{detalle.debe ? formatCurrency(detalle.debe) : ''}</td>
                      <td className="px-3 py-3 text-right font-data">{detalle.haber ? formatCurrency(detalle.haber) : ''}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="border-t-2 border-gray-200 bg-gray-50 font-semibold dark:border-gray-700 dark:bg-gray-800"><tr><td className="px-3 py-2">Totales</td><td className="px-3 py-2 text-right font-data">{formatCurrency(asientoConsultado.totalDebe)}</td><td className="px-3 py-2 text-right font-data">{formatCurrency(asientoConsultado.totalHaber)}</td></tr></tfoot>
              </table>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        isOpen={confirmarLote}
        onClose={() => { if (!contabilizando) setConfirmarLote(false); }}
        onConfirm={contabilizarSeleccionados}
        title="Contabilizar comprobantes"
        message={`Se contabilizarán ${seleccionados.length} comprobante(s): ${seleccionados.map((a) => `#${a.numero}`).join(', ')}. Total Debe ${formatCurrency(seleccionados.reduce((s, a) => s + a.totalDebe, 0))}. Después solo se pueden corregir con un reverso.`}
        confirmText="Contabilizar"
        variant="warning"
        loading={contabilizando}
      />

      {/* Modal Asiento */}
      <Modal
        isOpen={showModal}
        onClose={cerrarModalEdicion}
        title={editingAsiento ? `${editingAsiento.estado === 'contabilizado' ? 'Corregir' : 'Editar'} Asiento #${editingAsiento.numero}` : 'Nuevo Asiento'}
        size="full"
        closeOnBackdrop={false}
        footer={
          <>
            <Button variant="secondary" onClick={cerrarModalEdicion}>
              Cancelar
            </Button>
            {editingAsiento?.estado !== 'contabilizado' && (
              <Button
                variant="ghost"
                onClick={() => handleSubmit(true)}
                disabled={!balanceado || formData.detalles.length === 0}
                title="Queda pendiente: se puede editar y no entra en los informes"
              >
                Guardar como borrador
              </Button>
            )}
            <Button
              onClick={() => handleSubmit()}
              disabled={guardandoCorreccion || !balanceado || formData.detalles.length === 0}
              title={
                formData.detalles.length === 0
                  ? 'Agrega al menos una línea'
                  : !balanceado
                  ? `Diferencia: ${formatCurrency(Math.abs(totales.debe - totales.haber))}`
                  : undefined
              }
            >
              {guardandoCorreccion ? 'Guardando...' : editingAsiento?.estado === 'contabilizado' ? 'Generar corrección' : 'Guardar y contabilizar'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {/* Datos cabecera */}
          <div className="grid grid-cols-2 gap-4">
            <Input
              label="Fecha"
              type="date"
              value={formData.fecha}
              onChange={(e) => cambiarFecha(e.target.value)}
            />
            <Input
              label="Número"
              value={String(editingAsiento?.numero ?? state.numeroAsiento ?? '')}
              disabled
              hint="Se asigna automáticamente"
            />
          </div>
          <div>
            <Textarea
              label="Glosa"
              value={formData.glosa}
              onChange={(e) => {
                setFormData({ ...formData, glosa: e.target.value });
                if (formErrors.descripcion) setFormErrors({ ...formErrors, descripcion: '' });
              }}
              placeholder="Descripción del asiento contable"
              rows={2}
              error={formErrors.descripcion}
            />
          </div>
          {editingAsiento?.estado === 'contabilizado' && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 dark:border-amber-800 dark:bg-amber-950/30">
              <p className="mb-2 text-sm text-amber-800 dark:text-amber-300">El comprobante ya está contabilizado. Al guardar se crearán un reverso y un comprobante corregido para conservar la trazabilidad.</p>
              <Textarea label="Motivo de la corrección" value={motivoCorreccion} onChange={e => setMotivoCorreccion(e.target.value)} placeholder="Ej.: corrección de cuenta o monto" rows={2} />
            </div>
          )}

          {/* Líneas del asiento */}
          <div className="border border-gray-200 dark:border-gray-700 rounded-lg">
            <div className="overflow-hidden rounded-t-lg">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700">
                <tr>
                  <th className="px-3 py-2 text-left text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase">Cuenta</th>
                  <th className="px-3 py-2 text-right text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase w-28">Debe</th>
                  <th className="px-3 py-2 text-right text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase w-28">Haber</th>
                  <th className="px-3 py-2 w-10"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                {formData.detalles.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-3 py-4 text-center text-xs text-gray-400 dark:text-gray-500">
                      Agrega cuentas usando el formulario de abajo
                    </td>
                  </tr>
                ) : (
                  formData.detalles.map((detalle, index) => (
                    <tr key={index} className="hover:bg-gray-50/80 dark:hover:bg-gray-800/50">
                      <td className="px-3 py-2">
                        <span className="font-data text-xs text-gray-400 dark:text-gray-500 mr-2">{detalle.cuentaCodigo}</span>
                        <span className="text-gray-800 dark:text-gray-200">{detalle.cuentaNombre}</span>
                        {detalle.nombreAuxiliar && (
                          <span className="block text-xs text-primary dark:text-blue-400 mt-0.5">
                            {detalle.rutAuxiliar} — {detalle.nombreAuxiliar}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right font-data text-gray-900 dark:text-gray-100">
                        {detalle.debe > 0 ? formatCurrency(detalle.debe) : ''}
                      </td>
                      <td className="px-3 py-2 text-right font-data text-gray-900 dark:text-gray-100">
                        {detalle.haber > 0 ? formatCurrency(detalle.haber) : ''}
                      </td>
                      <td className="px-3 py-2 text-center">
                        <button
                          onClick={() => editarLinea(index)}
                          className={`mr-1 rounded p-1 transition-[background-color,color] duration-150 ${indiceLineaEditando === index ? 'bg-primary/10 text-primary' : 'text-gray-400 hover:bg-primary/10 hover:text-primary'}`}
                          title="Editar línea"
                          aria-label={`Editar línea ${index + 1}`}
                        >
                          <Edit2 size={13} />
                        </button>
                        <button
                          onClick={() => eliminarLinea(index)}
                          className="p-1 text-red-400 dark:text-red-500 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded
                            transition-[background-color,color] duration-150 active:scale-[0.93]"
                        >
                          <Trash2 size={13} />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              <tfoot className="bg-gray-50 dark:bg-gray-800 border-t border-gray-200 dark:border-gray-700">
                <tr className="font-semibold text-gray-700 dark:text-gray-300">
                  <td className="px-3 py-2 text-xs uppercase">Totales</td>
                  <td className="px-3 py-2 text-right font-data">{formatCurrency(totales.debe)}</td>
                  <td className="px-3 py-2 text-right font-data">{formatCurrency(totales.haber)}</td>
                  <td></td>
                </tr>
              </tfoot>
            </table>
            </div>

            {/* Agregar línea */}
            <div className="p-3 bg-gray-50/50 dark:bg-gray-800/40 border-t border-gray-200 dark:border-gray-700 rounded-b-lg space-y-2">
              {indiceLineaEditando !== null && (
                <div className="flex items-center justify-between rounded-lg border border-primary/20 bg-primary/5 px-3 py-2 text-xs text-primary">
                  <span>Editando línea {indiceLineaEditando + 1}. Modifica la cuenta o el monto y guarda los cambios.</span>
                  <button type="button" onClick={() => { setIndiceLineaEditando(null); setNuevaLinea({ cuentaId: '', debe: 0, haber: 0, rutAuxiliar: '', nombreAuxiliar: '', documentoId: '' }); setEntidadElegidaId(''); }} className="font-semibold hover:underline">Cancelar</button>
                </div>
              )}
              <div className="grid grid-cols-4 gap-2 items-end">
                <div className="col-span-2">
                  <SearchSelect
                    value={nuevaLinea.cuentaId}
                    onChange={(v) => {
                      setNuevaLinea({ ...nuevaLinea, cuentaId: v, rutAuxiliar: '', nombreAuxiliar: '', documentoId: '' });
                      setEntidadElegidaId('');
                    }}
                    options={cuentasOptions}
                    placeholder="Seleccionar cuenta..."
                  />
                </div>
                <MontoInput
                  placeholder="Debe"
                  value={nuevaLinea.debe}
                  onChange={(v) => setNuevaLinea({ ...nuevaLinea, debe: v, haber: 0 })}
                  className="text-right"
                />
                <MontoInput
                  placeholder="Haber"
                  value={nuevaLinea.haber}
                  onChange={(v) => setNuevaLinea({ ...nuevaLinea, haber: v, debe: 0 })}
                  className="text-right"
                />
              </div>

              {/* Cuentas de control (Clientes/Proveedores/Honorarios/Trabajadores): piden
                  RUT y, si tiene documentos pendientes, cuál se está
                  pagando/cobrando — eso alimenta la cuenta corriente. */}
              {cuentaNuevaLinea?.requiereAuxiliar && (
                <div className="grid grid-cols-2 gap-2 pt-1 border-t border-dashed border-gray-300 dark:border-gray-600">
                  <SearchSelect
                    value={entidadElegidaId}
                    onChange={seleccionarEntidadAuxiliar}
                    options={entidadesOptions}
                    placeholder="RUT / nombre..."
                  />
                  <SearchSelect
                    value={nuevaLinea.documentoId}
                    onChange={seleccionarDocumentoAuxiliar}
                    options={documentosPendientesOptions}
                    placeholder="Documento (opcional)..."
                  />
                  {faltaSueldoDelMes && (
                    <p role="status" className="col-span-2 text-xs text-amber-700 dark:text-amber-400">
                      No hay saldo pendiente del mes del comprobante ({formData.fecha.slice(0, 7)}). Si corresponde a otro mes, elígelo en Documento.
                    </p>
                  )}
                </div>
              )}
              <div className="mt-2 flex justify-end">
                <Button size="sm" variant="secondary" onClick={agregarLinea}>
                  {indiceLineaEditando === null ? '+ Agregar línea' : 'Guardar cambios de línea'}
                </Button>
              </div>
            </div>
          </div>

          {/* Indicador de balance */}
          <div
            className={`p-3 rounded-lg flex items-center justify-center gap-2 text-sm font-medium ${
              balanceado && formData.detalles.length > 0
                ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800'
                : formData.detalles.length === 0
                ? 'bg-gray-50 dark:bg-gray-800/50 text-gray-400 dark:text-gray-500 border border-gray-200 dark:border-gray-700'
                : 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-400 border border-red-200 dark:border-red-800'
            }`}
          >
            {balanceado && formData.detalles.length > 0 ? (
              <>
                <CheckCircle size={16} />
                Asiento balanceado
              </>
            ) : formData.detalles.length === 0 ? (
              <>
                <AlertCircle size={16} />
                Agrega al menos dos líneas
              </>
            ) : (
              <>
                <AlertCircle size={16} />
                <span className="font-data">Diferencia: {formatCurrency(Math.abs(totales.debe - totales.haber))}</span>
              </>
            )}
          </div>

          {(formErrors[''] || formErrors.detalles) && (
            <p className="text-xs text-red-600 dark:text-red-400 flex items-center gap-1">
              <AlertCircle size={12} />
              {formErrors[''] || formErrors.detalles}
            </p>
          )}

          {/* Guardar como plantilla */}
          {formData.detalles.length > 0 && (
            <div className="flex justify-start">
              <button
                type="button"
                onClick={() => setShowGuardarPlantillaModal(true)}
                className="flex items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400 hover:text-primary dark:hover:text-blue-400 transition-colors"
              >
                <BookmarkPlus size={13} />
                Guardar como plantilla reutilizable
              </button>
            </div>
          )}
        </div>
      </Modal>
      <Modal isOpen={!!reversoId} onClose={() => setReversoId(null)} title="Reversar comprobante" size="sm" footer={<><Button variant="secondary" onClick={() => setReversoId(null)}>Cancelar</Button><Button onClick={confirmarReverso} disabled={motivoReverso.trim().length < 3}>Generar reverso</Button></>}><Textarea label="Motivo obligatorio" value={motivoReverso} onChange={e => setMotivoReverso(e.target.value)} placeholder="Explique por qué se revierte el comprobante" /></Modal>

      {/* Modal — Biblioteca de plantillas */}
      <Modal
        isOpen={showPlantillasModal}
        onClose={() => setShowPlantillasModal(false)}
        title="Plantillas de asientos"
        size="lg"
        footer={<Button variant="secondary" onClick={() => setShowPlantillasModal(false)}>Cerrar</Button>}
      >
        {plantillas.length === 0 ? (
          <div className="py-12 text-center">
            <Bookmark size={32} className="text-gray-300 dark:text-gray-600 mx-auto mb-3" />
            <p className="text-sm text-gray-500 dark:text-gray-400">No hay plantillas guardadas</p>
            <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">Crea un asiento y usa "Guardar como plantilla"</p>
          </div>
        ) : (
          <div className="space-y-2">
            {plantillas.map(p => (
              <div key={p.id} className="flex items-center justify-between p-3 rounded-lg border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800/50">
                <div>
                  <p className="text-sm font-medium text-gray-900 dark:text-gray-100">{p.nombre}</p>
                  <p className="text-xs text-gray-500 dark:text-gray-400">{p.glosa} · {p.detalles.length} líneas · usado {p.usosCount}x</p>
                </div>
                <div className="flex items-center gap-2">
                  <Button size="sm" onClick={() => { aplicarPlantilla(p); setShowModal(true); }}>
                    Usar
                  </Button>
                  <button
                    onClick={() => dispatch({ type: 'DELETE_PLANTILLA', payload: p.id })}
                    className="p-1.5 text-gray-400 dark:text-gray-500 hover:text-red-500 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded transition-colors"
                    title="Eliminar plantilla"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Modal>

      {/* Modal — Guardar como plantilla */}
      <Modal
        isOpen={showGuardarPlantillaModal}
        onClose={() => setShowGuardarPlantillaModal(false)}
        title="Guardar como plantilla"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setShowGuardarPlantillaModal(false)}>Cancelar</Button>
            <Button onClick={guardarComoPlantilla}>Guardar</Button>
          </>
        }
      >
        <Input
          label="Nombre de la plantilla *"
          value={nombrePlantilla}
          onChange={e => setNombrePlantilla(e.target.value)}
          placeholder="Ej: Depreciación mensual activos"
          autoFocus
        />
        <p className="text-xs text-gray-400 dark:text-gray-500 mt-2">La glosa y todas las líneas del asiento actual se guardarán como plantilla.</p>
      </Modal>

      {/* Confirmación de eliminación */}
      <ConfirmDialog
        isOpen={!!confirmDeleteId}
        onClose={() => setConfirmDeleteId(null)}
        onConfirm={handleConfirmDelete}
        title="Eliminar asiento"
        message="Esta acción eliminará el asiento permanentemente y no se puede deshacer. ¿Confirmas?"
        confirmText="Sí, eliminar"
        cancelText="Cancelar"
        variant="danger"
      />

      <ConfirmDialog
        isOpen={!!confirmAnularId}
        onClose={() => setConfirmAnularId(null)}
        onConfirm={handleConfirmAnular}
        loading={anulando}
        title="Anular comprobante contabilizado"
        message="El comprobante no se eliminará físicamente. Quedará anulado, fuera de los informes activos y con su trazabilidad conservada. ¿Confirmas?"
        confirmText="Sí, anular"
        cancelText="Cancelar"
        variant="warning"
      />
    </div>
  );
}
