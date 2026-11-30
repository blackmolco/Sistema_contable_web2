/**
 * Columnas de una cuenta en el Balance de 8 columnas. La columna la decide el
 * saldo, no el tipo de cuenta: un banco en sobregiro va al Pasivo y un pasivo
 * con saldo deudor al Activo. Ninguna columna lleva negativos.
 */
export function columnasBalance(tipo: string, sumasDebe: number, sumasHaber: number) {
  const saldo = sumasDebe - sumasHaber;
  const saldoDeudor = Math.max(saldo, 0);
  const saldoAcreedor = Math.max(-saldo, 0);
  const esResultado = tipo === 'ingreso' || tipo === 'gasto';
  return {
    sumasDebe,
    sumasHaber,
    saldoDeudor,
    saldoAcreedor,
    inventarioActivo: esResultado ? 0 : saldoDeudor,
    inventarioPasivo: esResultado ? 0 : saldoAcreedor,
    resultadoPerdida: esResultado ? saldoDeudor : 0,
    resultadoGanancia: esResultado ? saldoAcreedor : 0,
  };
}
