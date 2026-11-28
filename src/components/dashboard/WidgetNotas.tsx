import React from 'react';
import { Plus, X } from 'lucide-react';

export interface NotaRapida {
  id: string;
  contenido: string;
  color: string;
  fecha: string;
}

export const NOTA_COLORES = ['#fef3c7', '#dbeafe', '#d1fae5', '#fce7f3', '#ede9fe', '#fee2e2'];

interface Props {
  notas: NotaRapida[];
  notaColor: string;
  setNotaColor: (c: string) => void;
  newNota: string;
  setNewNota: (v: string) => void;
  addNota: () => void;
  deleteNota: (id: string) => void;
}

export function WidgetNotas({ notas, notaColor, setNotaColor, newNota, setNewNota, addNota, deleteNota }: Props) {
  return (
    <div className="space-y-3">
      <div className="flex gap-1.5 flex-wrap mb-2">
        {NOTA_COLORES.map(c => (
          <button
            key={c}
            onClick={() => setNotaColor(c)}
            type="button"
            aria-label={`Color de nota ${NOTA_COLORES.indexOf(c) + 1}`}
            aria-pressed={notaColor === c}
            className={`w-6 h-6 rounded-full transition-transform ${notaColor === c ? 'scale-125 ring-2 ring-gray-400' : ''}`}
            style={{ backgroundColor: c }}
          />
        ))}
      </div>
      <div className="flex gap-2">
        <input
          type="text"
          value={newNota}
          onChange={e => setNewNota(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && addNota()}
          placeholder="Nueva nota..."
          aria-label="Texto de la nueva nota"
          className="flex-1 px-3 py-1.5 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-primary"
        />
        <button type="button" onClick={addNota} aria-label="Guardar nota" className="px-3 py-1.5 bg-primary text-white rounded-lg text-sm hover:bg-primary/90">
          <Plus size={14} />
        </button>
      </div>
      <div className="space-y-2 max-h-52 overflow-y-auto">
        {notas.map(nota => (
          <div
            key={nota.id}
            className="p-3 rounded-lg relative group"
            style={{ backgroundColor: nota.color }}
          >
            <p className="text-sm pr-8" style={{ color: '#1f2937' }}>{nota.contenido}</p>
            <p className="text-xs mt-1" style={{ color: '#4b5563' }}>
              {new Date(nota.fecha).toLocaleDateString('es-CL')}
            </p>
            <button
              onClick={() => deleteNota(nota.id)}
              type="button"
              aria-label="Eliminar nota"
              className="absolute top-1 right-1 flex h-8 w-8 items-center justify-center rounded hover:bg-black/5"
            >
              <X size={14} color="#4b5563" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
