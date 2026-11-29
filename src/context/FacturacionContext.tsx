import React, { createContext, useContext, useReducer, useEffect, useRef, useCallback, ReactNode } from 'react';
import { DocumentoTributario, Honorario } from '../types';
import { storageKey } from '../utils/empresaStorage';
import { useAppStore } from '../stores/appStore';
import { useAuthStore } from '../stores/authStore';
import {
  isAuthenticated,
  fetchDocumentos, saveDocumento, updateDocumento, deleteDocumento,
  fetchHonorarios, saveHonorario, updateHonorario, deleteHonorario,
} from '../services/apiSync';
import { reportSyncError } from '../services/syncEvents';

const STORAGE_KEY = storageKey('scc_facturacion');

// ============ ESTADO ============
export interface FacturacionState {
  documentos: DocumentoTributario[];
  numeroDocumento: number;
  honorarios: Honorario[];
}

const initialState: FacturacionState = {
  documentos: [],
  numeroDocumento: 1,
  honorarios: [],
};

function initFromStorage(): FacturacionState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return { ...initialState, ...JSON.parse(raw) };
  } catch { /* datos corruptos — usar defaults */ }
  return initialState;
}

// ============ ACCIONES ============
export type FacturacionAction =
  | { type: 'ADD_DOCUMENTO'; payload: DocumentoTributario }
  | { type: 'BATCH_ADD_DOCUMENTOS'; payload: DocumentoTributario[] }
  | { type: 'UPDATE_DOCUMENTO'; payload: DocumentoTributario }
  | { type: 'DELETE_DOCUMENTO'; payload: string }
  | { type: 'ADD_HONORARIO'; payload: Honorario }
  | { type: 'UPDATE_HONORARIO'; payload: Honorario }
  | { type: 'DELETE_HONORARIO'; payload: string }
  | { type: 'LOAD_FACTURACION'; payload: Partial<FacturacionState> };

// ============ REDUCER ============
function reducer(state: FacturacionState, action: FacturacionAction): FacturacionState {
  switch (action.type) {
    case 'ADD_DOCUMENTO':
      return { ...state, documentos: [...state.documentos, action.payload], numeroDocumento: state.numeroDocumento + 1 };
    case 'BATCH_ADD_DOCUMENTOS': {
      const clave = (d: DocumentoTributario) => `${d.tipo}|${d.numero}`;
      const nuevasClaves = new Set(action.payload.map(clave));
      const sinDuplicados = state.documentos.filter(d => !nuevasClaves.has(clave(d)));
      const numNuevos = action.payload.length - (state.documentos.length - sinDuplicados.length);
      return { ...state, documentos: [...sinDuplicados, ...action.payload], numeroDocumento: state.numeroDocumento + Math.max(0, numNuevos) };
    }
    case 'UPDATE_DOCUMENTO':
      return { ...state, documentos: state.documentos.map(d => d.id === action.payload.id ? action.payload : d) };
    case 'DELETE_DOCUMENTO':
      return { ...state, documentos: state.documentos.filter(d => d.id !== action.payload) };
    case 'ADD_HONORARIO':
      return { ...state, honorarios: [...state.honorarios, action.payload] };
    case 'UPDATE_HONORARIO':
      return { ...state, honorarios: state.honorarios.map(h => h.id === action.payload.id ? action.payload : h) };
    case 'DELETE_HONORARIO':
      return { ...state, honorarios: state.honorarios.filter(h => h.id !== action.payload) };
    case 'LOAD_FACTURACION':
      return { ...state, ...action.payload };
    default:
      return state;
  }
}

// Crear, editar y borrar pasan por las funciones del contexto, que esperan al
// servidor. Con dispatch solo se refresca la pantalla.
export type FacturacionAccionPublica = Extract<FacturacionAction, { type: 'UPDATE_DOCUMENTO' | 'LOAD_FACTURACION' }>;

// ============ CONTEXTO ============
interface FacturacionContextType {
  state: FacturacionState;
  dispatch: React.Dispatch<FacturacionAccionPublica>;
  guardarDocumento: (doc: DocumentoTributario, esNuevo: boolean) => Promise<void>;
  eliminarDocumento: (id: string) => Promise<void>;
  guardarHonorario: (honorario: Honorario, esNuevo: boolean) => Promise<void>;
  eliminarHonorario: (id: string) => Promise<void>;
}

const FacturacionContext = createContext<FacturacionContextType | undefined>(undefined);

export function FacturacionProvider({ children }: { children: ReactNode }) {
  const [state, baseDispatch] = useReducer(reducer, undefined, initFromStorage);
  const isFirstRender = useRef(true);
  const loadedForEmpresa = useRef<string | null>(null);
  const empresaId = useAppStore(s => s.empresaActiva?.id ?? null);
  const authReady = useAuthStore(s => s.isAuthenticated);

  useEffect(() => {
    if (isFirstRender.current) { isFirstRender.current = false; return; }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }, [state]);

  const getEmpresaRut = () => {
    try {
      const raw = localStorage.getItem('app-storage');
      if (raw) return JSON.parse(raw)?.state?.empresaActiva?.rut || '00.000.000-0';
    } catch { /* ignore */ }
    return '00.000.000-0';
  };

  useEffect(() => {
    const cargar = () => {
      if (!isAuthenticated() || loadedForEmpresa.current === empresaId) return;
      loadedForEmpresa.current = empresaId;

      Promise.all([fetchDocumentos(), fetchHonorarios()]).then(([apiDocs, apiHonorarios]) => {
        // El servidor es siempre la fuente de verdad: si esta vacio, el estado local
        // tambien queda vacio (no se re-sube la cache local — eso resucitaba datos
        // ya borrados intencionalmente en el servidor).
        baseDispatch({
          type: 'LOAD_FACTURACION',
          payload: {
            documentos: apiDocs,
            honorarios: apiHonorarios,
            numeroDocumento: apiDocs.length > 0
              ? Math.max(...apiDocs.map(d => d.numero), 0) + 1
              : 1,
          },
        });
      }).catch(e => reportSyncError('cargar documentos y honorarios desde el servidor', e));
    };

    // empresaId/authReady (reactivos via zustand) no bastan solos como
    // disparador: el provider se monta antes de que termine el login, y
    // ambos pueden venir precargados (persistidos) de una sesion anterior
    // sin volver a cambiar de valor. 'scc:login' es la señal confiable de
    // que se acaba de iniciar sesion en esta pestaña — fuerza la recarga
    // aunque loadedForEmpresa ya coincida con el empresaId actual.
    const cargarForzado = () => { loadedForEmpresa.current = null; cargar(); };
    if (authReady) cargar();
    window.addEventListener('scc:login', cargarForzado);
    return () => window.removeEventListener('scc:login', cargarForzado);
  }, [empresaId, authReady]);

  const guardarDocumento = useCallback(async (doc: DocumentoTributario, esNuevo: boolean) => {
    if (esNuevo) {
      const { id } = await saveDocumento(doc, getEmpresaRut());
      baseDispatch({ type: 'ADD_DOCUMENTO', payload: { ...doc, id } });
    } else {
      await updateDocumento(doc, getEmpresaRut());
      baseDispatch({ type: 'UPDATE_DOCUMENTO', payload: doc });
    }
  }, []);

  const eliminarDocumento = useCallback(async (id: string) => {
    await deleteDocumento(id);
    baseDispatch({ type: 'DELETE_DOCUMENTO', payload: id });
  }, []);

  const guardarHonorario = useCallback(async (honorario: Honorario, esNuevo: boolean) => {
    if (esNuevo) {
      const { id } = await saveHonorario(honorario);
      baseDispatch({ type: 'ADD_HONORARIO', payload: { ...honorario, id } });
    } else {
      await updateHonorario(honorario);
      baseDispatch({ type: 'UPDATE_HONORARIO', payload: honorario });
    }
  }, []);

  const eliminarHonorario = useCallback(async (id: string) => {
    await deleteHonorario(id);
    baseDispatch({ type: 'DELETE_HONORARIO', payload: id });
  }, []);

  return (
    <FacturacionContext.Provider value={{ state, dispatch: baseDispatch, guardarDocumento, eliminarDocumento, guardarHonorario, eliminarHonorario }}>
      {children}
    </FacturacionContext.Provider>
  );
}

export function useFacturacion() {
  const ctx = useContext(FacturacionContext);
  if (!ctx) throw new Error('useFacturacion debe usarse dentro de FacturacionProvider');
  return ctx;
}
