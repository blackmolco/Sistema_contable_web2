import { useState } from 'react';
import { Button } from './ui/FormElements';
import { useConfirm } from './ui/ConfirmDialog';
import { useApp } from '../context/AppContext';
import { useAppStore } from '../stores';
import { archivarDatosLocales, conservarPendientes } from '../utils/datosLocales';

interface Props<T> {
  clave: string;
  campo: 'flujoCaja' | 'productos';
  /** Lo que hay guardado solo en este equipo. */
  leer: () => T[];
  /** Cómo se llaman en el aviso: "movimientos", "productos". */
  nombre: string;
  subir: (item: T) => Promise<void>;
}

export function AvisoDatosLocales<T>({ clave, campo, leer, nombre, subir }: Props<T>) {
  const [pendientes, setPendientes] = useState<T[]>(leer);
  const [subiendo, setSubiendo] = useState(false);
  const empresa = useAppStore((s) => s.empresaActiva?.razonSocial ?? 'la empresa activa');
  const confirmar = useConfirm();
  const { showToast } = useApp();

  if (pendientes.length === 0) return null;

  const subirTodo = async () => {
    if (!await confirmar({
      title: `Subir ${nombre}`,
      message: `Se guardarán ${pendientes.length} ${nombre} en ${empresa}. Revisa que sea la empresa correcta.`,
      confirmText: 'Subir', variant: 'info',
    })) return;
    setSubiendo(true);
    const fallidos: T[] = [];
    let motivo = '';
    for (const item of pendientes) {
      try {
        await subir(item);
      } catch (e) {
        fallidos.push(item);
        motivo = e instanceof Error ? e.message : 'Error inesperado';
      }
    }
    if (fallidos.length === 0) {
      archivarDatosLocales(clave);
      showToast('success', 'Datos subidos', `${pendientes.length} ${nombre} quedaron en ${empresa}.`);
    } else {
      conservarPendientes(clave, campo, fallidos);
      showToast('error', `Faltan ${fallidos.length} ${nombre} por subir`, motivo);
    }
    setPendientes(fallidos);
    setSubiendo(false);
  };

  const descartar = async () => {
    if (!await confirmar({
      title: 'Ocultar estos datos',
      message: `Los ${pendientes.length} ${nombre} de este equipo no se subirán. Queda una copia en el navegador.`,
      confirmText: 'No subirlos', variant: 'warning',
    })) return;
    archivarDatosLocales(clave);
    setPendientes([]);
  };

  return (
    <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 dark:border-amber-700 dark:bg-amber-950/30">
      <p className="text-sm text-amber-900 dark:text-amber-200">
        Guardados solo en este equipo: {pendientes.length} ({nombre}). Si son de {empresa}, súbelos para no perderlos.
      </p>
      <div className="flex gap-2">
        <Button variant="secondary" onClick={descartar} disabled={subiendo}>No subirlos</Button>
        <Button onClick={subirTodo} disabled={subiendo}>{subiendo ? 'Subiendo…' : `Subir a ${empresa}`}</Button>
      </div>
    </div>
  );
}
