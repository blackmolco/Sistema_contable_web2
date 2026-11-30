import { useCallback, useEffect, useState } from 'react';
import * as XLSX from 'xlsx';
import { ChevronLeft, ChevronRight, FileSpreadsheet, RefreshCw } from 'lucide-react';
import { Card } from '../components/ui/Cards';
import { Button, Input, Select } from '../components/ui/FormElements';
import { apiFetch } from '../services/httpClient';
import { useApp } from '../context/AppContext';
import { ACCIONES, ENTIDADES, nombreAccion, nombreEntidad, resumirDetalle } from '../utils/bitacora';

interface Evento {
  id: number;
  fecha: string;
  accion: string;
  entidad: string;
  entidadId: string;
  detalles: string | null;
  ipOrigen: string | null;
  usuario?: { nombre: string; email: string } | null;
}

interface Respuesta { data: Evento[]; pagination: { total: number; totalPages: number } }

const POR_PAGINA = 50;
// Tope de la descarga: 100 por página del servidor.
const MAX_PAGINAS_DESCARGA = 100;

const fechaHora = (iso: string) => new Date(iso).toLocaleString('es-CL', { dateStyle: 'short', timeStyle: 'medium' });
const opciones = (mapa: Record<string, string>, todos: string) => [
  { value: '', label: todos },
  ...Object.entries(mapa).sort((a, b) => a[1].localeCompare(b[1])).map(([value, label]) => ({ value, label })),
];

export default function AuditLog() {
  const { showToast } = useApp();
  const [filtros, setFiltros] = useState({ accion: '', entidad: '', desde: '', hasta: '' });
  const [pagina, setPagina] = useState(1);
  const [datos, setDatos] = useState<Respuesta | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(true);
  const [descargando, setDescargando] = useState(false);

  const pedir = useCallback((numero: number, limite: number) => {
    const consulta = new URLSearchParams({ page: String(numero), limit: String(limite) });
    Object.entries(filtros).forEach(([k, v]) => { if (v) consulta.set(k, v); });
    return apiFetch<Respuesta>(`/api/audit-logs?${consulta}`);
  }, [filtros]);

  const cargar = useCallback(() => {
    setCargando(true);
    pedir(pagina, POR_PAGINA)
      .then((r) => { setDatos(r); setError(null); })
      .catch((e) => setError(e instanceof Error ? e.message : 'No se pudo leer la bitácora'))
      .finally(() => setCargando(false));
  }, [pedir, pagina]);

  useEffect(() => { cargar(); }, [cargar]);

  const filtrar = (campo: keyof typeof filtros, valor: string) => {
    setFiltros((f) => ({ ...f, [campo]: valor }));
    setPagina(1);
  };

  const descargar = async () => {
    setDescargando(true);
    try {
      const eventos: Evento[] = [];
      let paginas = 1;
      for (let n = 1; n <= Math.min(paginas, MAX_PAGINAS_DESCARGA); n++) {
        const r = await pedir(n, 100);
        eventos.push(...r.data);
        paginas = r.pagination.totalPages;
      }
      const hoja = XLSX.utils.json_to_sheet(eventos.map((e) => ({
        Fecha: fechaHora(e.fecha),
        Usuario: e.usuario?.nombre ?? '',
        Correo: e.usuario?.email ?? '',
        Acción: nombreAccion(e.accion),
        Registro: nombreEntidad(e.entidad),
        Identificador: e.entidadId,
        Detalle: resumirDetalle(e.detalles).slice(0, 32000),
        'Dirección IP': e.ipOrigen ?? '',
      })));
      const libro = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(libro, hoja, 'Bitácora');
      XLSX.writeFile(libro, `bitacora_${new Date().toISOString().slice(0, 10)}.xlsx`);
      if (paginas > MAX_PAGINAS_DESCARGA) {
        showToast('warning', 'Descarga parcial', 'Se incluyeron los 10.000 eventos más recientes. Usa las fechas para descargar el resto.');
      }
    } catch (e) {
      showToast('error', 'No se pudo descargar', e instanceof Error ? e.message : 'Error inesperado');
    } finally {
      setDescargando(false);
    }
  };

  const total = datos?.pagination.total ?? 0;
  const paginas = Math.max(1, datos?.pagination.totalPages ?? 1);

  return (
    <div className="space-y-6">
      <div className="page-header">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">Log de Auditoría</h1>
          <p className="page-header-subtitle">Quién hizo qué y cuándo, según el registro del servidor</p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" icon={<RefreshCw size={16} />} onClick={cargar} disabled={cargando}>Actualizar</Button>
          <Button icon={<FileSpreadsheet size={16} />} onClick={descargar} disabled={descargando || total === 0}>
            {descargando ? 'Preparando…' : 'Descargar Excel'}
          </Button>
        </div>
      </div>

      <Card className="filter-bar">
        <div className="grid w-full gap-4 sm:grid-cols-4">
          <Select label="Acción" value={filtros.accion} onChange={(e) => filtrar('accion', e.target.value)} options={opciones(ACCIONES, 'Todas')} />
          <Select label="Registro" value={filtros.entidad} onChange={(e) => filtrar('entidad', e.target.value)} options={opciones(ENTIDADES, 'Todos')} />
          <Input label="Desde" type="date" value={filtros.desde} onChange={(e) => filtrar('desde', e.target.value)} />
          <Input label="Hasta" type="date" value={filtros.hasta} onChange={(e) => filtrar('hasta', e.target.value)} />
        </div>
      </Card>

      {error ? (
        <p role="alert" className="rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-800">{error}</p>
      ) : (
        <Card padding="none">
          <div className="table-scroll">
            <table className="w-full min-w-[820px] text-sm">
              <thead>
                <tr className="border-b border-gray-200 text-left text-xs uppercase text-gray-500 dark:border-gray-700">
                  <th className="px-4 py-3">Fecha</th>
                  <th className="px-4 py-3">Usuario</th>
                  <th className="px-4 py-3">Acción</th>
                  <th className="px-4 py-3">Registro</th>
                  <th className="px-4 py-3">Detalle</th>
                </tr>
              </thead>
              <tbody>
                {datos?.data.map((e) => (
                  <tr key={e.id} className="border-b border-gray-100 align-top dark:border-gray-800">
                    <td className="whitespace-nowrap px-4 py-3 font-data">{fechaHora(e.fecha)}</td>
                    <td className="px-4 py-3" title={e.usuario?.email}>{e.usuario?.nombre ?? '—'}</td>
                    <td className="px-4 py-3">{nombreAccion(e.accion)}</td>
                    <td className="px-4 py-3">{nombreEntidad(e.entidad)}</td>
                    <td className="max-w-md px-4 py-3 text-xs text-gray-600 dark:text-gray-400">
                      <details>
                        <summary className="cursor-pointer truncate">{resumirDetalle(e.detalles) || 'Sin detalle'}</summary>
                        <p className="mt-2 break-all">{resumirDetalle(e.detalles)}</p>
                        <p className="mt-1">Identificador: {e.entidadId}{e.ipOrigen ? ` · IP ${e.ipOrigen}` : ''}</p>
                      </details>
                    </td>
                  </tr>
                ))}
                {!cargando && datos?.data.length === 0 && (
                  <tr><td colSpan={5} className="px-4 py-10 text-center text-gray-500">No hay eventos con esos filtros.</td></tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between gap-3 border-t border-gray-200 p-4 text-sm text-gray-600 dark:border-gray-700 dark:text-gray-300">
            <span>{cargando ? 'Cargando…' : `${total.toLocaleString('es-CL')} eventos`}</span>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="secondary" icon={<ChevronLeft size={14} />} onClick={() => setPagina((p) => p - 1)} disabled={cargando || pagina <= 1}>Anterior</Button>
              <span>{pagina} de {paginas}</span>
              <Button size="sm" variant="secondary" icon={<ChevronRight size={14} />} onClick={() => setPagina((p) => p + 1)} disabled={cargando || pagina >= paginas}>Siguiente</Button>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}
