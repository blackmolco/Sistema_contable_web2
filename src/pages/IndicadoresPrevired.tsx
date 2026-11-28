import { useCallback, useEffect, useRef, useState } from 'react';
import { Landmark, Upload, Plus, Save } from 'lucide-react';
import { Card } from '../components/ui/Cards';
import { Button, Input } from '../components/ui/FormElements';
import { Modal } from '../components/ui/Modal';
import { useApp } from '../context/AppContext';
import { usePuedeCargarIndicadores } from '../services/permisoIndicadores';
import { apiFetch, apiFetchRaw } from '../services/httpClient';
import { getErrorMessage } from '../services/errorHandler';
import { formatCurrency, getNombreMes } from '../utils/calculos';
import {
  AFPS, GRUPOS, aFormulario, conservarCorregidos, desdeFormulario, diferencias, esBoletinSinCorreccion, soloIndicadores,
  type BoletinLeido, type Indicadores,
} from '../utils/indicadoresPrevired';

interface Lectura {
  archivo: string;
  boletin?: BoletinLeido;
  error?: string;
  incluir: boolean;
  conservar: boolean;
}

const nombrePeriodo = (periodo: string) => `${getNombreMes(Number(periodo.slice(5, 7)))} ${periodo.slice(0, 4)}`;
const porciento = (n: number | undefined) => (n === undefined ? '—' : `${n.toLocaleString('es-CL', { maximumFractionDigits: 2 })}%`);
const uf = (n: number) => `$${n.toLocaleString('es-CL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function IndicadoresPrevired() {
  const { showToast } = useApp();
  const puedeCargar = usePuedeCargarIndicadores();

  const [meses, setMeses] = useState<Indicadores[] | null>(null);
  const [lecturas, setLecturas] = useState<Lectura[] | null>(null);
  const [leyendo, setLeyendo] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [editando, setEditando] = useState<{ periodo: string; valores: Record<string, string>; copiadoDe?: string } | null>(null);
  const inputArchivos = useRef<HTMLInputElement>(null);

  const cargar = useCallback(async () => {
    try {
      setMeses(await apiFetch<Indicadores[]>('/api/indices-previsionales'));
    } catch (err) {
      setMeses([]);
      showToast('error', 'Error', `No se pudieron cargar los indicadores: ${getErrorMessage(err)}`);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { cargar(); }, [cargar]);

  const leerArchivos = async (archivos: File[]) => {
    setLeyendo(true);
    const resultado: Lectura[] = [];
    for (const archivo of archivos) {
      try {
        const cuerpo = new FormData();
        cuerpo.append('archivo', archivo);
        const res = await apiFetchRaw('/api/indices-previsionales/leer-pdf', { method: 'POST', body: cuerpo });
        const datos = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(datos.error || `Error ${res.status}`);
        const boletin = datos as BoletinLeido;
        resultado.push({ archivo: archivo.name, boletin, incluir: true, conservar: esBoletinSinCorreccion(boletin) });
      } catch (err) {
        resultado.push({ archivo: archivo.name, error: getErrorMessage(err), incluir: false, conservar: false });
      }
    }
    resultado.sort((a, b) => (a.boletin?.periodo ?? '').localeCompare(b.boletin?.periodo ?? ''));
    setLecturas(resultado);
    setLeyendo(false);
  };

  const enviar = async (indice: Indicadores) => {
    const res = await apiFetchRaw('/api/indices-previsionales', { method: 'POST', body: JSON.stringify(indice) });
    const datos = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(datos.error || `Error ${res.status}`);
  };

  const guardarLecturas = async () => {
    const elegidas = (lecturas ?? []).filter(l => l.incluir && l.boletin);
    setGuardando(true);
    let guardados = 0;
    try {
      for (const l of elegidas) {
        const indice = l.conservar ? conservarCorregidos(l.boletin!) : soloIndicadores(l.boletin!);
        await enviar({ ...indice, detalle: { ...indice.detalle, fuente: l.archivo } });
        guardados++;
      }
      showToast('success', 'Indicadores guardados', `${guardados} mes(es) cargados desde los boletines de Previred.`);
      setLecturas(null);
    } catch (err) {
      showToast('error', 'Error al guardar', `Se guardaron ${guardados} de ${elegidas.length}. ${getErrorMessage(err)}`);
    } finally {
      setGuardando(false);
      cargar();
    }
  };

  const guardarEdicion = async () => {
    if (!editando) return;
    const { indice, faltan } = desdeFormulario(editando.periodo, editando.valores);
    if (!indice) {
      showToast('error', 'Faltan datos', `Completa: ${faltan.join(', ')}.`);
      return;
    }
    setGuardando(true);
    try {
      await enviar(indice);
      showToast('success', 'Indicadores guardados', `${nombrePeriodo(indice.periodo)} quedó actualizado.`);
      setEditando(null);
      cargar();
    } catch (err) {
      showToast('error', 'Error al guardar', getErrorMessage(err));
    } finally {
      setGuardando(false);
    }
  };

  const abrirNuevo = () => {
    const ultimo = meses?.[0] ?? null;
    setEditando({ periodo: '', valores: aFormulario(ultimo), copiadoDe: ultimo?.periodo });
  };

  const campo = (ruta: string, etiqueta: string, ocultarEtiqueta = false) => (
    <Input
      key={ruta}
      id={`ind-${ruta}`}
      label={ocultarEtiqueta ? undefined : etiqueta}
      aria-label={etiqueta}
      type="number"
      step="any"
      min="0"
      disabled={!puedeCargar}
      value={editando?.valores[ruta] ?? ''}
      onChange={e => setEditando(a => a && ({ ...a, valores: { ...a.valores, [ruta]: e.target.value } }))}
    />
  );

  const porGuardar = (lecturas ?? []).filter(l => l.incluir && l.boletin).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-primary/10 rounded-xl"><Landmark size={22} className="text-primary" /></div>
          <div>
            <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">Indicadores Previred</h1>
            <p className="text-sm text-gray-500 dark:text-gray-400">Valores del mes con que se calculan las liquidaciones. Sirven para todas las empresas.</p>
          </div>
        </div>
        {puedeCargar && (
          <div className="flex gap-2">
            <input
              ref={inputArchivos}
              type="file"
              accept="application/pdf,.pdf"
              multiple
              className="hidden"
              onChange={e => { const archivos = Array.from(e.target.files ?? []); e.target.value = ''; if (archivos.length) leerArchivos(archivos); }}
            />
            <Button variant="secondary" icon={<Plus size={16} />} onClick={abrirNuevo}>Agregar a mano</Button>
            <Button icon={<Upload size={16} />} disabled={leyendo} onClick={() => inputArchivos.current?.click()}>
              {leyendo ? 'Leyendo...' : 'Importar boletines (PDF)'}
            </Button>
          </div>
        )}
      </div>

      {!puedeCargar && (
        <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          Puedes consultar los indicadores. Los carga el administrador del sistema o un usuario autorizado, porque se aplican a todas las empresas.
        </p>
      )}

      <Card padding="none">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 dark:border-gray-700 text-left text-xs uppercase text-gray-500">
                <th className="px-4 py-3">Mes</th><th className="px-4 py-3 text-right">UF</th><th className="px-4 py-3 text-right">UTM</th>
                <th className="px-4 py-3 text-right">Sueldo mínimo</th><th className="px-4 py-3 text-right">SIS</th>
                <th className="px-4 py-3 text-right">Seguro Social</th><th className="px-4 py-3">Datos</th><th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
              {meses === null && <tr><td colSpan={8} className="px-4 py-10 text-center text-gray-400">Cargando...</td></tr>}
              {meses?.length === 0 && <tr><td colSpan={8} className="px-4 py-10 text-center text-gray-500">Todavía no hay indicadores cargados.</td></tr>}
              {meses?.map(m => {
                const ss = m.detalle?.seguroSocial;
                const completo = !!m.detalle?.afp && !!m.detalle?.afc;
                return (
                  <tr key={m.periodo} className="hover:bg-gray-50 dark:hover:bg-gray-800/50">
                    <td className="px-4 py-3 font-semibold text-gray-900 dark:text-gray-100">{nombrePeriodo(m.periodo)}</td>
                    <td className="px-4 py-3 text-right font-data">{uf(m.valorUf)}</td>
                    <td className="px-4 py-3 text-right font-data">{formatCurrency(m.valorUtm)}</td>
                    <td className="px-4 py-3 text-right font-data">{formatCurrency(m.sueldoMinimo)}</td>
                    <td className="px-4 py-3 text-right font-data">{porciento(m.tasaSis * 100)}</td>
                    <td className="px-4 py-3 text-right font-data">{porciento(ss ? (ss.expectativaVida ?? 0) + (ss.rentabilidadProtegida ?? 0) : undefined)}</td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${completo ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                        {completo ? 'Completos' : 'Solo básicos'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button type="button" onClick={() => setEditando({ periodo: m.periodo, valores: aFormulario(m) })} className="text-xs font-semibold text-primary hover:underline">
                        {puedeCargar ? 'Ver / editar' : 'Ver'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Revisión de los PDF antes de guardar */}
      <Modal isOpen={!!lecturas} onClose={() => setLecturas(null)} title="Revisa antes de guardar" size="lg" closeOnBackdrop={false}
        footer={<>
          <Button variant="secondary" onClick={() => setLecturas(null)}>Cancelar</Button>
          <Button onClick={guardarLecturas} disabled={guardando || porGuardar === 0} icon={<Save size={16} />}>
            {guardando ? 'Guardando...' : `Guardar ${porGuardar} mes(es)`}
          </Button>
        </>}
      >
        <div className="space-y-3 max-h-[60vh] overflow-y-auto">
          {lecturas?.map((l, i) => {
            const cambiar = (cambio: Partial<Lectura>) => setLecturas(lista => lista!.map((x, j) => (j === i ? { ...x, ...cambio } : x)));
            if (!l.boletin) {
              return <div key={l.archivo} className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"><strong>{l.archivo}:</strong> {l.error}</div>;
            }
            const b = l.boletin;
            const nuevo = l.conservar ? conservarCorregidos(b) : soloIndicadores(b);
            const cambios = diferencias(nuevo, b.actual);
            return (
              <div key={l.archivo} className="rounded-lg border border-gray-200 dark:border-gray-700 px-3 py-2 text-sm">
                <label className="flex items-center gap-2 font-semibold text-gray-900 dark:text-gray-100">
                  <input type="checkbox" checked={l.incluir} onChange={e => cambiar({ incluir: e.target.checked })} />
                  {nombrePeriodo(b.periodo)}
                  <span className="text-xs font-normal text-gray-500">{b.actual ? 'actualiza un mes cargado' : 'mes nuevo'}</span>
                </label>
                <p className="mt-1 text-xs text-gray-600 dark:text-gray-300">
                  UF {uf(nuevo.valorUf)} · UTM {formatCurrency(nuevo.valorUtm)} · Sueldo mínimo {formatCurrency(nuevo.sueldoMinimo)} · SIS {porciento(nuevo.tasaSis * 100)}
                </p>
                {cambios.length > 0 && (
                  <p className="mt-1 text-xs text-amber-700">Cambia: {cambios.map(c => `${c.etiqueta} ${c.antes.toLocaleString('es-CL')} → ${c.despues.toLocaleString('es-CL')}`).join(' · ')}</p>
                )}
                {b.avisos.map(a => <p key={a} className="mt-1 text-xs text-amber-700">{a}</p>)}
                {esBoletinSinCorreccion(b) && (
                  <label className="mt-2 flex items-start gap-2 rounded bg-amber-50 px-2 py-1.5 text-xs text-amber-800">
                    <input type="checkbox" className="mt-0.5" checked={l.conservar} onChange={e => cambiar({ conservar: e.target.checked })} />
                    Este boletín trae un sueldo mínimo menor que el cargado (corrección retroactiva). Mantener el sueldo mínimo y la asignación familiar ya corregidos.
                  </label>
                )}
              </div>
            );
          })}
        </div>
      </Modal>

      {/* Ver, editar o agregar un mes */}
      <Modal isOpen={!!editando} onClose={() => setEditando(null)} size="xl" closeOnBackdrop={false}
        title={editando?.periodo ? `Indicadores — ${/^\d{4}-\d{2}$/.test(editando.periodo) ? nombrePeriodo(editando.periodo) : editando.periodo}` : 'Agregar mes'}
        footer={<>
          <Button variant="secondary" onClick={() => setEditando(null)}>{puedeCargar ? 'Cancelar' : 'Cerrar'}</Button>
          {puedeCargar && <Button onClick={guardarEdicion} disabled={guardando} icon={<Save size={16} />}>{guardando ? 'Guardando...' : 'Guardar'}</Button>}
        </>}
      >
        {editando && (
          <div className="space-y-5 max-h-[65vh] overflow-y-auto pr-1">
            {editando.copiadoDe !== undefined && (
              <>
                <Input id="ind-periodo" label="Mes de las remuneraciones" type="month" value={editando.periodo}
                  onChange={e => setEditando(a => a && ({ ...a, periodo: e.target.value }))} />
                <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                  Los valores vienen copiados de {nombrePeriodo(editando.copiadoDe)}: revísalos todos contra el boletín del mes antes de guardar.
                </p>
              </>
            )}
            {GRUPOS.map(g => (
              <fieldset key={g.titulo}>
                <legend className="mb-2 text-sm font-semibold text-gray-800 dark:text-gray-100">{g.titulo}</legend>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-3">{g.campos.map(c => campo(c.ruta, c.etiqueta))}</div>
              </fieldset>
            ))}
            <fieldset>
              <legend className="mb-2 text-sm font-semibold text-gray-800 dark:text-gray-100">Cotización AFP (%)</legend>
              <div className="grid grid-cols-4 gap-2 items-center text-xs text-gray-500">
                <span>AFP</span><span>Trabajador</span><span>Empleador</span><span>Total</span>
                {AFPS.map(a => (
                  <div key={a.clave} className="contents">
                    <span className="text-sm text-gray-800 dark:text-gray-100">{a.nombre}</span>
                    {campo(`detalle.afp.${a.clave}.trabajador`, `${a.nombre}: trabajador`, true)}
                    {campo(`detalle.afp.${a.clave}.empleador`, `${a.nombre}: empleador`, true)}
                    {campo(`detalle.afp.${a.clave}.total`, `${a.nombre}: total`, true)}
                  </div>
                ))}
              </div>
            </fieldset>
          </div>
        )}
      </Modal>
    </div>
  );
}
