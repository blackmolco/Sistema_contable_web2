import { useAppStore } from '../stores';

/** Líneas que encabezan un libro descargado: empresa, título, período y si es borrador. */
export function useEncabezadoLibro() {
  const empresa = useAppStore((s) => s.empresaActiva);
  return (titulo: string, periodo: string, borrador = false) => [
    empresa?.razonSocial ?? '',
    empresa?.rut ? `RUT ${empresa.rut}` : '',
    borrador ? `${titulo} (BORRADOR: incluye comprobantes pendientes)` : titulo,
    periodo,
  ].filter(Boolean);
}
