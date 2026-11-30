/** Cómo se muestran los eventos de la bitácora del servidor. */
export const ACCIONES: Record<string, string> = {
  CREAR: 'Creó',
  ACTUALIZAR: 'Modificó',
  ELIMINAR: 'Eliminó',
  CONTABILIZAR: 'Contabilizó',
  ANULAR: 'Anuló',
  REVERSAR: 'Reversó',
  CORREGIR: 'Corrigió',
  APLICAR_PAGO_COBRO: 'Aplicó pago o cobro',
  SUBIR: 'Subió archivo',
  INICIAR_IMPORTACION: 'Inició importación',
  FINALIZAR_IMPORTACION: 'Terminó importación',
  CERRAR_IMPORTACION_INTERRUPTA: 'Cerró importación interrumpida',
  REVERTIR_IMPORTACION: 'Revirtió importación',
  EXPORTAR_RESPALDO: 'Descargó respaldo',
  BLOQUEO_LOGIN: 'Cuenta bloqueada por intentos',
  SOLICITAR_RESTABLECER_CLAVE: 'Pidió restablecer clave',
  RESTABLECER_CLAVE: 'Restableció su clave',
};

export const ENTIDADES: Record<string, string> = {
  AsientoContable: 'Comprobante',
  DocumentoTributario: 'Documento tributario',
  Honorario: 'Honorario',
  IngresoDocumento: 'Ingreso de documento',
  Cuenta: 'Cuenta contable',
  Entidad: 'Cliente o proveedor',
  Empresa: 'Empresa',
  Usuario: 'Usuario',
  Trabajador: 'Trabajador',
  LiquidacionSueldo: 'Liquidación de sueldo',
  ConfigCentralizacionRemuneraciones: 'Cuentas de remuneraciones',
  ConfigCuentasSistema: 'Cuentas del sistema',
  ConfigTributaria: 'Régimen y PPM',
  IndicePrevisional: 'Indicadores Previred',
  ImportacionSII: 'Importación SII',
  LibroCompra: 'Libro de compras',
  LibroVenta: 'Libro de ventas',
  ActivoFijo: 'Activo fijo',
  TesoreriaMovimiento: 'Movimiento de tesorería',
  TesoreriaSaldo: 'Saldo de tesorería',
  InventarioProducto: 'Producto de inventario',
  Documento: 'Archivo',
};

export const nombreAccion = (codigo: string) => ACCIONES[codigo] ?? codigo;
export const nombreEntidad = (codigo: string) => ENTIDADES[codigo] ?? codigo;

/** El detalle viene como texto JSON: se muestra campo por campo. */
export function resumirDetalle(detalles: string | null | undefined): string {
  if (!detalles) return '';
  try {
    const datos = JSON.parse(detalles);
    if (!datos || typeof datos !== 'object') return String(datos);
    return Object.entries(datos)
      .filter(([, v]) => v !== null && v !== undefined && v !== '')
      .map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`)
      .join(' · ');
  } catch {
    return detalles;
  }
}
