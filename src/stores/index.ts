export { useAuthStore } from './authStore';
export type { User } from './authStore';

export { useAppStore } from './appStore';
export type { Empresa, Notificacion, Tarea } from './appStore';

// ===== TESORERIA STORE (migrado de TesoreriaService) =====
export interface FlujoCaja {
  id: string;
  fecha: string;
  tipo: 'entrada' | 'salida';
  categoria: string;
  descripcion: string;
  monto: number;
  origen: 'factura' | 'honorario' | 'arriendo' | 'sueldo' | 'proveedor' | 'impuesto' | 'otro';
  estado: 'proyectado' | 'confirmado' | 'realizado';
}

export interface ProyeccionFlujo {
  fecha: string;
  saldo: number;
  entradas: number;
  salidas: number;
}

export interface AlertaTesoreria {
  id: string;
  tipo: 'warning' | 'danger' | 'info';
  mensaje: string;
  monto?: number;
}

export interface ProductoInventario {
  id: string;
  codigo: string;
  nombre: string;
  descripcion: string;
  categoria: string;
  unidad: string;
  precioCosto: number;
  precioVenta: number;
  stockActual: number;
  stockMinimo: number;
  ubicacion?: string;
  proveedor?: string;
  activo: boolean;
}

export interface AlertaStock {
  producto: ProductoInventario;
  tipo: 'minimo' | 'agotado' | 'exceso';
  mensaje: string;
}

// ===== TESORERIA STORE =====
import { create } from 'zustand';
import { formatCurrency } from '../utils/calculos';
import * as api from '../services/cajaInventarioApi';

const motivo = (e: unknown) => (e instanceof Error ? e.message : 'No se pudo cargar desde el servidor');

interface TesoreriaState {
  flujoCaja: FlujoCaja[];
  saldoInicial: number;
  errorCarga: string | null;
  cargar: () => Promise<void>;
  agregarMovimiento: (m: Omit<FlujoCaja, 'id'>) => Promise<void>;
  actualizarMovimiento: (id: string, datos: Omit<FlujoCaja, 'id'>) => Promise<void>;
  eliminarMovimiento: (id: string) => Promise<void>;
  setSaldoInicial: (monto: number) => Promise<void>;
  calcularSaldoProyectado: (fecha?: string) => number;
  proyectarFlujo: (dias?: number) => ProyeccionFlujo[];
  detectarAnomalias: () => AlertaTesoreria[];
  obtenerSugerencias: () => string[];
}

export const useTesoreriaStore = create<TesoreriaState>()(
    (set, get) => ({
      flujoCaja: [],
      saldoInicial: 0,
      errorCarga: null,

      cargar: async () => {
        try {
          const [flujoCaja, saldoInicial] = await Promise.all([api.fetchMovimientos(), api.fetchSaldoInicial()]);
          set({ flujoCaja, saldoInicial, errorCarga: null });
        } catch (e) {
          set({ errorCarga: motivo(e) });
        }
      },

      agregarMovimiento: async (m) => {
        const nuevo = await api.crearMovimiento(m);
        set((s) => ({ flujoCaja: [nuevo, ...s.flujoCaja] }));
      },

      actualizarMovimiento: async (id, datos) => {
        const guardado = await api.editarMovimiento(id, datos);
        set((s) => ({ flujoCaja: s.flujoCaja.map((f) => (f.id === id ? guardado : f)) }));
      },

      eliminarMovimiento: async (id) => {
        await api.borrarMovimiento(id);
        set((s) => ({ flujoCaja: s.flujoCaja.filter((f) => f.id !== id) }));
      },

      setSaldoInicial: async (monto) => {
        await api.guardarSaldoInicial(monto);
        set({ saldoInicial: monto });
      },

      calcularSaldoProyectado: (fecha) => {
        const { flujoCaja, saldoInicial } = get();
        const limite = fecha || new Date().toISOString();
        let saldo = saldoInicial;
        flujoCaja.filter((f) => f.estado !== 'realizado' && f.fecha <= limite)
          .forEach((f) => { saldo += f.tipo === 'entrada' ? f.monto : -f.monto; });
        return saldo;
      },

      proyectarFlujo: (dias = 30) => {
        const { flujoCaja, saldoInicial } = get();
        const r: ProyeccionFlujo[] = [];
        const hoy = new Date();
        let saldo = saldoInicial;
        flujoCaja.filter((f) => f.fecha <= hoy.toISOString().split('T')[0] && f.estado === 'realizado')
          .forEach((f) => { saldo += f.tipo === 'entrada' ? f.monto : -f.monto; });
        for (let i = 0; i <= dias; i++) {
          const d = new Date(hoy);
          d.setDate(d.getDate() + i);
          const fs = d.toISOString().split('T')[0];
          const en = flujoCaja.filter((f) => f.fecha === fs && f.tipo === 'entrada').reduce((a, b) => a + b.monto, 0);
          const sa = flujoCaja.filter((f) => f.fecha === fs && f.tipo === 'salida').reduce((a, b) => a + b.monto, 0);
          saldo += en - sa;
          r.push({ fecha: fs, saldo, entradas: en, salidas: sa });
        }
        return r;
      },

      detectarAnomalias: () => {
        const { flujoCaja } = get();
        const a: AlertaTesoreria[] = [];
        const sp = get().calcularSaldoProyectado();
        if (sp < 0) a.push({ id: 'a1', tipo: 'danger', mensaje: 'Saldo proyectado negativo', monto: sp });
        else if (sp < 1000000) a.push({ id: 'a2', tipo: 'warning', mensaje: 'Saldo bajo', monto: sp });
        const pp = flujoCaja.filter((f) => {
          const d = Math.ceil((new Date(f.fecha).getTime() - Date.now()) / 86400000);
          return f.tipo === 'salida' && f.estado !== 'realizado' && d >= 0 && d <= 7;
        });
        if (pp.length > 0) a.push({ id: 'a3', tipo: 'warning', mensaje: `${pp.length} pagos esta semana` });
        const im = flujoCaja.filter((f) => f.origen === 'impuesto' && f.estado !== 'realizado');
        if (im.length > 0) a.push({ id: 'a4', tipo: 'info', mensaje: `${im.length} obligaciones tributarias` });
        return a;
      },

      obtenerSugerencias: () => {
        const { flujoCaja } = get();
        const s: string[] = [];
        const saldo = get().calcularSaldoProyectado();
        const fv = flujoCaja.filter((f) => {
          if (f.origen !== 'factura' || f.tipo !== 'entrada') return false;
          const v = new Date(f.fecha);
          v.setDate(v.getDate() + 30);
          return v < new Date() && f.estado !== 'realizado';
        });
        if (fv.length > 0) s.push(`Recuperar ${fv.length} facturas por ${formatCurrency(fv.reduce((a, b) => a + b.monto, 0))}`);
        if (saldo < 2000000) s.push('Considerar linea de credito');
        if (saldo > 10000000) s.push('Evaluar inversiones a corto plazo');
        return s;
      },
    })
);

// ===== INVENTARIO STORE =====

interface InventarioState {
  productos: ProductoInventario[];
  errorCarga: string | null;
  cargar: () => Promise<void>;
  agregarProducto: (p: Omit<ProductoInventario, 'id'>) => Promise<void>;
  actualizarProducto: (id: string, datos: Omit<ProductoInventario, 'id'>) => Promise<void>;
  eliminarProducto: (id: string) => Promise<void>;
  verificarAlertas: () => AlertaStock[];
  getResumen: () => { totalProductos: number; totalValorizado: number; bajoStock: number; agotados: number };
}

export const useInventarioStore = create<InventarioState>()(
    (set, get) => ({
      productos: [],
      errorCarga: null,

      cargar: async () => {
        try {
          set({ productos: await api.fetchProductos(), errorCarga: null });
        } catch (e) {
          set({ errorCarga: motivo(e) });
        }
      },

      agregarProducto: async (datos) => {
        const nuevo = await api.crearProducto(datos);
        set((s) => ({ productos: [...s.productos, nuevo] }));
      },

      actualizarProducto: async (id, datos) => {
        const guardado = await api.editarProducto(id, datos);
        set((s) => ({ productos: s.productos.map((p) => (p.id === id ? guardado : p)) }));
      },

      eliminarProducto: async (id) => {
        await api.borrarProducto(id);
        set((s) => ({ productos: s.productos.filter((p) => p.id !== id) }));
      },

      verificarAlertas: () => {
        const { productos } = get();
        const a: AlertaStock[] = [];
        productos.filter((p) => p.activo).forEach((p) => {
          if (p.stockActual <= 0) a.push({ producto: p, tipo: 'agotado', mensaje: `${p.nombre} agotado` });
          else if (p.stockActual <= p.stockMinimo) a.push({ producto: p, tipo: 'minimo', mensaje: `${p.nombre} bajo stock (${p.stockActual}/${p.stockMinimo})` });
          else if (p.stockActual > p.stockMinimo * 3) a.push({ producto: p, tipo: 'exceso', mensaje: `${p.nombre} exceso de stock` });
        });
        return a;
      },



      getResumen: () => {
        const { productos } = get();
        const activos = productos.filter((p) => p.activo);
        return {
          totalProductos: activos.length,
          totalValorizado: activos.reduce((s, p) => s + p.stockActual * p.precioCosto, 0),
          bajoStock: activos.filter((p) => p.stockActual <= p.stockMinimo && p.stockActual > 0).length,
          agotados: activos.filter((p) => p.stockActual <= 0).length,
        };
      },
    })
);
