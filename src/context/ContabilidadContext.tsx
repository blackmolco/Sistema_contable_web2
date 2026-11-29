import React, { createContext, useContext, useReducer, useEffect, useRef, useCallback, ReactNode } from 'react';
import { Cuenta, AsientoContable, RegistroLibro, PlantillaAsiento } from '../types';
import { PLAN_CUENTAS_DEFAULT } from '../data/normativa';
import { storageKey } from '../utils/empresaStorage';
import {
  isAuthenticated,
  fetchCuentas, saveCuenta, updateCuenta, deleteCuenta,
  fetchAsientos, saveAsiento, updateAsientoEstado, deleteAsiento,
} from '../services/apiSync';
import { useAppStore } from '../stores/appStore';
import { useAuthStore } from '../stores/authStore';
import { reportSyncError } from '../services/syncEvents';

const STORAGE_KEY = storageKey('scc_contabilidad');

// ============ ESTADO ============
export interface ContabilidadState {
  cuentas: Cuenta[];
  asientos: AsientoContable[];
  numeroAsiento: number;
  libroVentas: RegistroLibro[];
  libroCompras: RegistroLibro[];
  rutCuentas: Record<string, { cuentaCodigo: string; cuentaNombre: string }>;
  plantillas: PlantillaAsiento[];
}

const initialState: ContabilidadState = {
  cuentas: PLAN_CUENTAS_DEFAULT,
  asientos: [],
  numeroAsiento: 1,
  libroVentas: [],
  libroCompras: [],
  rutCuentas: {},
  plantillas: [],
};

function initFromStorage(): ContabilidadState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        ...initialState,
        ...parsed,
        asientos: Array.isArray(parsed.asientos) ? parsed.asientos : initialState.asientos,
        cuentas: Array.isArray(parsed.cuentas) ? parsed.cuentas : initialState.cuentas,
        plantillas: Array.isArray(parsed.plantillas) ? parsed.plantillas : initialState.plantillas,
      };
    }
  } catch { /* datos corruptos — usar defaults */ }
  return initialState;
}

// ============ ACCIONES ============
export type ContabilidadAction =
  | { type: 'ADD_CUENTA'; payload: Cuenta }
  | { type: 'UPDATE_CUENTA'; payload: Cuenta }
  | { type: 'DELETE_CUENTA'; payload: string }
  | { type: 'ADD_ASIENTO'; payload: AsientoContable }
  | { type: 'UPDATE_ASIENTO'; payload: AsientoContable }
  | { type: 'SET_ESTADO_ASIENTO'; payload: { id: string; estado: AsientoContable['estado'] } }
  | { type: 'DELETE_ASIENTO'; payload: string }
  | { type: 'ADD_REGISTRO_VENTA'; payload: RegistroLibro }
  | { type: 'ADD_REGISTRO_COMPRA'; payload: RegistroLibro }
  | { type: 'SET_RUT_CUENTA'; payload: { rut: string; cuentaCodigo: string; cuentaNombre: string } }
  | { type: 'ADD_PLANTILLA'; payload: PlantillaAsiento }
  | { type: 'UPDATE_PLANTILLA'; payload: PlantillaAsiento }
  | { type: 'DELETE_PLANTILLA'; payload: string }
  | { type: 'INCREMENT_USO_PLANTILLA'; payload: string }
  | { type: 'LOAD_CONTABILIDAD'; payload: Partial<ContabilidadState> };

// ============ REDUCER ============
function reducer(state: ContabilidadState, action: ContabilidadAction): ContabilidadState {
  switch (action.type) {
    case 'ADD_CUENTA':
      return { ...state, cuentas: [...state.cuentas, action.payload] };
    case 'UPDATE_CUENTA':
      return { ...state, cuentas: state.cuentas.map(c => c.id === action.payload.id ? action.payload : c) };
    case 'DELETE_CUENTA':
      return { ...state, cuentas: state.cuentas.filter(c => c.id !== action.payload) };
    case 'ADD_ASIENTO':
      return { ...state, asientos: [...state.asientos.filter(a => a.id !== action.payload.id), action.payload], numeroAsiento: Math.max(state.numeroAsiento, action.payload.numero + 1) };
    case 'UPDATE_ASIENTO':
      return { ...state, asientos: state.asientos.map(a => a.id === action.payload.id ? action.payload : a) };
    case 'SET_ESTADO_ASIENTO':
      return { ...state, asientos: state.asientos.map(a => a.id === action.payload.id ? { ...a, estado: action.payload.estado } : a) };
    case 'DELETE_ASIENTO':
      return { ...state, asientos: state.asientos.filter(a => a.id !== action.payload) };
    case 'ADD_REGISTRO_VENTA':
      return { ...state, libroVentas: [...state.libroVentas, action.payload] };
    case 'ADD_REGISTRO_COMPRA':
      return { ...state, libroCompras: [...state.libroCompras, action.payload] };
    case 'SET_RUT_CUENTA':
      return {
        ...state,
        rutCuentas: {
          ...state.rutCuentas,
          [action.payload.rut]: { cuentaCodigo: action.payload.cuentaCodigo, cuentaNombre: action.payload.cuentaNombre },
        },
      };
    case 'ADD_PLANTILLA':
      return { ...state, plantillas: [...(state.plantillas ?? []), action.payload] };
    case 'UPDATE_PLANTILLA':
      return { ...state, plantillas: (state.plantillas ?? []).map(p => p.id === action.payload.id ? action.payload : p) };
    case 'DELETE_PLANTILLA':
      return { ...state, plantillas: (state.plantillas ?? []).filter(p => p.id !== action.payload) };
    case 'INCREMENT_USO_PLANTILLA':
      return { ...state, plantillas: (state.plantillas ?? []).map(p => p.id === action.payload ? { ...p, usosCount: p.usosCount + 1 } : p) };
    case 'LOAD_CONTABILIDAD': {
      const p = action.payload;
      return {
        ...state,
        ...p,
        asientos: Array.isArray(p.asientos) ? p.asientos : state.asientos,
        cuentas: Array.isArray(p.cuentas) ? p.cuentas : state.cuentas,
        plantillas: Array.isArray(p.plantillas) ? p.plantillas : state.plantillas,
      };
    }
    default:
      return state;
  }
}

// Los comprobantes no se escriben con dispatch: se usan las funciones del
// contexto, que esperan la respuesta del servidor antes de cambiar la pantalla.
export type ContabilidadAccionPublica = Exclude<ContabilidadAction,
  { type: 'ADD_ASIENTO' | 'UPDATE_ASIENTO' | 'SET_ESTADO_ASIENTO' | 'DELETE_ASIENTO' }>;

// ============ CONTEXTO ============
interface ContabilidadContextType {
  state: ContabilidadState;
  dispatch: React.Dispatch<ContabilidadAccionPublica>;
  guardarAsiento: (asiento: AsientoContable) => Promise<AsientoContable>;
  cambiarEstadoAsiento: (id: string, estado: AsientoContable['estado']) => Promise<void>;
  eliminarAsiento: (id: string) => Promise<void>;
}

const ContabilidadContext = createContext<ContabilidadContextType | undefined>(undefined);

export function ContabilidadProvider({ children }: { children: ReactNode }) {
  const [state, baseDispatch] = useReducer(reducer, undefined, initFromStorage);
  const stateRef = useRef(state);
  const isFirstRender = useRef(true);
  const loadedForEmpresa = useRef<string | null>(null);
  const empresaId = useAppStore(s => s.empresaActiva?.id ?? null);
  const authReady = useAuthStore(s => s.isAuthenticated);

  stateRef.current = state;

  // Persist to localStorage
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }, [state]);

  // Load from API when empresa changes; if API empty, push local data (migración)
  useEffect(() => {
    const cargar = () => {
      if (!isAuthenticated() || !empresaId || loadedForEmpresa.current === empresaId) return;
      loadedForEmpresa.current = empresaId;

      Promise.all([
        fetchCuentas(),
        fetchAsientos(),
      ]).then(async ([apiCuentas, apiAsientos]) => {
        if (apiCuentas.length > 0 || apiAsientos.length > 0) {
          // API tiene datos → usarlos como fuente de verdad
          baseDispatch({
            type: 'LOAD_CONTABILIDAD',
            payload: {
              cuentas: apiCuentas.length > 0 ? apiCuentas : undefined,
              asientos: apiAsientos,
              numeroAsiento: apiAsientos.length > 0
                ? Math.max(...apiAsientos.map(a => a.numero), 0) + 1
                : undefined,
            },
          });
        } else {
          // API vacía → subir datos locales al servidor (migración única).
          // Antes cada fallo se tragaba en silencio: la UI ya mostraba las
          // 300 cuentas/asientos locales (vinieron de localStorage antes de
          // que esto corriera), pero si la N-esima subida fallaba (rate
          // limit, validacion) esa fila quedaba fantasma — visible en
          // pantalla, inexistente en el servidor, sin ningun aviso.
          const local = stateRef.current;
          // Subir cuentas ordenadas por nivel (padres antes que hijos, FK constraint)
          const cuentasOrdenadas = [...local.cuentas].sort((a, b) => (a.nivel ?? 1) - (b.nivel ?? 1));
          let fallidas = 0;
          for (const c of cuentasOrdenadas) {
            await saveCuenta(c).catch(() => { fallidas++; });
          }
          for (const a of local.asientos) {
            await saveAsiento(a).catch(() => { fallidas++; });
          }
          if (fallidas > 0) {
            reportSyncError(`migrar ${fallidas} registro(s) de contabilidad al servidor`, new Error('fallo la migracion inicial'));
          }
        }
      }).catch(e => reportSyncError('cargar contabilidad desde el servidor', e));
    };

    // empresaId/authReady (reactivos via zustand) no bastan solos como
    // disparador: el provider se monta antes de que termine el login, y
    // ambos pueden venir precargados (persistidos) de una sesion anterior
    // sin volver a cambiar de valor. 'scc:login' es la señal confiable de
    // que se acaba de iniciar sesion en esta pestaña.
    const cargarForzado = () => { loadedForEmpresa.current = null; cargar(); };
    if (authReady) cargar();
    window.addEventListener('scc:login', cargarForzado);
    return () => window.removeEventListener('scc:login', cargarForzado);
  }, [empresaId, authReady]);

  // Dispatch interceptor: sync writes to API
  const dispatch = useCallback((action: ContabilidadAccionPublica) => {
    baseDispatch(action);
    if (!isAuthenticated()) return;

    switch (action.type) {
      case 'ADD_CUENTA':
        saveCuenta(action.payload).catch(e => reportSyncError('crear cuenta', e));
        break;
      case 'UPDATE_CUENTA':
        updateCuenta(action.payload).catch(e => reportSyncError('actualizar cuenta', e));
        break;
      case 'DELETE_CUENTA':
        deleteCuenta(action.payload).catch(e => reportSyncError('eliminar cuenta', e));
        break;
    }
  }, []);

  // Sin respuesta del servidor puede haberse guardado igual: ante un error se
  // vuelve a leer lo que realmente quedó.
  const confirmarEnServidor = useCallback(async <T,>(tarea: () => Promise<T>): Promise<T> => {
    try {
      return await tarea();
    } catch (e) {
      window.dispatchEvent(new Event('scc:login'));
      throw e;
    }
  }, []);

  const guardarAsiento = useCallback((asiento: AsientoContable) => confirmarEnServidor(async () => {
    const esNuevo = !stateRef.current.asientos.some(a => a.id === asiento.id);
    const { id, numero } = await saveAsiento(asiento);
    const guardado = { ...asiento, id, numero };
    baseDispatch({ type: esNuevo ? 'ADD_ASIENTO' : 'UPDATE_ASIENTO', payload: guardado });
    return guardado;
  }), [confirmarEnServidor]);

  const cambiarEstadoAsiento = useCallback((id: string, estado: AsientoContable['estado']) => confirmarEnServidor(async () => {
    await updateAsientoEstado(id, estado);
    baseDispatch({ type: 'SET_ESTADO_ASIENTO', payload: { id, estado } });
  }), [confirmarEnServidor]);

  const eliminarAsiento = useCallback((id: string) => confirmarEnServidor(async () => {
    await deleteAsiento(id);
    baseDispatch({ type: 'DELETE_ASIENTO', payload: id });
  }), [confirmarEnServidor]);

  return (
    <ContabilidadContext.Provider value={{ state, dispatch, guardarAsiento, cambiarEstadoAsiento, eliminarAsiento }}>
      {children}
    </ContabilidadContext.Provider>
  );
}

export function useContabilidad() {
  const ctx = useContext(ContabilidadContext);
  if (!ctx) throw new Error('useContabilidad debe usarse dentro de ContabilidadProvider');
  return ctx;
}
