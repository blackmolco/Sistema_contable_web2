import { describe, it, expect } from 'vitest';
import { puedeRecargar, type ContextoRecarga } from './actualizacionApp';

const MIN = 60 * 1000;
const base: ContextoRecarga = { haySesion: true, msDesdeAbierta: 30 * MIN, msInactivo: 0, editando: false };

describe('puedeRecargar', () => {
  it('no recarga mientras el usuario esta trabajando', () => {
    expect(puedeRecargar({ ...base, msInactivo: 10_000 })).toBe(false);
    expect(puedeRecargar({ ...base, msInactivo: 2 * MIN })).toBe(false);
  });

  it('recarga cuando lleva 3 minutos sin tocar nada', () => {
    expect(puedeRecargar({ ...base, msInactivo: 3 * MIN })).toBe(true);
    expect(puedeRecargar({ ...base, msInactivo: 2 * 60 * MIN })).toBe(true); // volvio tras horas
  });

  it('no recarga con un campo de texto con el foco, aunque este inactivo', () => {
    expect(puedeRecargar({ ...base, msInactivo: 30 * MIN, editando: true })).toBe(false);
  });

  it('recarga al tiro en la pantalla de ingreso (no hay nada que perder)', () => {
    expect(puedeRecargar({ ...base, haySesion: false })).toBe(true);
  });

  it('recarga al tiro si la pagina se acaba de abrir (primer minuto)', () => {
    expect(puedeRecargar({ ...base, msDesdeAbierta: 20_000, msInactivo: 0 })).toBe(true);
    expect(puedeRecargar({ ...base, msDesdeAbierta: 59_000, msInactivo: 0 })).toBe(true);
    expect(puedeRecargar({ ...base, msDesdeAbierta: 61_000, msInactivo: 0 })).toBe(false);
  });
});
