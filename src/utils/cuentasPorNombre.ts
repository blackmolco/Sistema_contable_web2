// Cuentas que algunas pantallas necesitan y que cada plan nombra distinto.
// Se buscan por nombre y, si no, por el codigo del plan estandar. Nunca se
// inventa un identificador: el servidor rechaza las cuentas que no existen.
import { Cuenta, TipoCuenta } from '../types';

export interface Criterio {
  rotulo: string; // como pedirle al usuario que la cree
  tipos: TipoCuenta[];
  nombres: RegExp[]; // en orden de preferencia, sobre el nombre sin tildes ni mayusculas
  codigos: string[];
}

export interface CuentaDeLinea {
  cuentaId: string;
  cuentaCodigo: string;
  cuentaNombre: string;
}

const normalizar = (texto: string) =>
  texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

export function buscarCuentaPorNombre(cuentas: Cuenta[], criterio: Criterio): CuentaDeLinea | null {
  const posibles = cuentas.filter((c) => c.permiteMovimiento && criterio.tipos.includes(c.tipo));
  const cuenta = criterio.nombres.map((n) => posibles.find((c) => n.test(normalizar(c.nombre)))).find(Boolean)
    ?? criterio.codigos.map((codigo) => posibles.find((c) => c.codigo === codigo)).find(Boolean);
  return cuenta ? { cuentaId: cuenta.id, cuentaCodigo: cuenta.codigo, cuentaNombre: cuenta.nombre } : null;
}

const activo = (rotulo: string, nombre: string, codigo: string): Criterio =>
  ({ rotulo, tipos: ['activo'], nombres: [new RegExp(`^(${nombre})$`)], codigos: [codigo] });

const acumulada = (rotulo: string, nombre: string, codigo: string): Criterio =>
  ({ rotulo, tipos: ['activo'], nombres: [new RegExp(`^dep(\\.|reciacion)? ?acum(ulada|\\.)? (de )?(${nombre})$`)], codigos: [codigo] });

const COMPUTACION = 'equipos (computacionales|de computacion)';
const VEHICULOS = 'vehiculos( y equipos de transporte)?';
const MUEBLES = 'muebles y utiles( de oficina)?';
const MAQUINARIA = 'maquinarias?( y equipos)?';
const INMUEBLES = 'edificios( e inmuebles)?|construcciones( e instalaciones)?|inmuebles';

export const CUENTAS_ACTIVO = {
  computacional: activo('Equipos Computacionales', COMPUTACION, '1-03-006-0001'),
  vehiculo: activo('Vehículos', VEHICULOS, '1-03-004-0001'),
  mueble: activo('Muebles y Útiles', MUEBLES, '1-03-005-0001'),
  maquinaria: activo('Maquinaria y Equipos', MAQUINARIA, '1-03-003-0001'),
  inmueble: activo('Construcciones o Edificios', INMUEBLES, '1-03-002-0001'),
};

export const CUENTAS_DEPRECIACION_ACUMULADA = {
  computacional: acumulada('Dep. Acumulada Equipos Computacionales', COMPUTACION, '1-03-006-0002'),
  vehiculo: acumulada('Dep. Acumulada Vehículos', VEHICULOS, '1-03-004-0002'),
  mueble: acumulada('Dep. Acumulada Muebles y Útiles', MUEBLES, '1-03-005-0002'),
  maquinaria: acumulada('Dep. Acumulada Maquinaria', MAQUINARIA, '1-03-003-0002'),
  inmueble: acumulada('Dep. Acumulada Construcciones', INMUEBLES, '1-03-002-0002'),
};

export const CUENTA_GASTO_DEPRECIACION: Criterio = {
  rotulo: 'Depreciación del Ejercicio', tipos: ['gasto'],
  nombres: [/^depreciacion( del ejercicio)?$/, /^gasto (por )?depreciacion( activo fijo)?$/], codigos: ['5-02-006-0001'],
};

// La correccion monetaria puede quedar a favor (abono) o en contra (cargo).
export const CUENTA_CORRECCION_ABONO: Criterio = {
  rotulo: 'Corrección Monetaria', tipos: ['ingreso', 'gasto'],
  nombres: [/^correccion monetaria saldo acreedor$/, /^correccion monetaria$/], codigos: [],
};
export const CUENTA_CORRECCION_CARGO: Criterio = {
  rotulo: 'Corrección Monetaria', tipos: ['gasto'],
  nombres: [/^correccion monetaria( saldo deudor)?$/], codigos: [],
};

export const CUENTA_COSTO_VENTAS: Criterio = {
  rotulo: 'Costo de Ventas', tipos: ['gasto'], nombres: [/^costos? de ventas?$/], codigos: ['5-01-001-0001'],
};
export const CUENTA_MERCADERIAS: Criterio = {
  rotulo: 'Mercaderías', tipos: ['activo'],
  nombres: [/^existencias mercaderias$/, /^mercaderias( afectas)?$/], codigos: ['1-02-003-0001'],
};
