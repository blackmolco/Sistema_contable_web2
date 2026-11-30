import { describe, expect, it } from 'vitest';
import { nombreAccion, nombreEntidad, resumirDetalle } from './bitacora';

describe('bitácora', () => {
  it('traduce acción y registro, y deja el código si no lo conoce', () => {
    expect(nombreAccion('CREAR')).toBe('Creó');
    expect(nombreEntidad('AsientoContable')).toBe('Comprobante');
    expect(nombreAccion('OTRA')).toBe('OTRA');
  });

  it('resume el detalle sin los campos vacíos', () => {
    expect(resumirDetalle('{"numero":4,"glosa":"","totalDebe":100}')).toBe('numero: 4 · totalDebe: 100');
    expect(resumirDetalle('texto suelto')).toBe('texto suelto');
    expect(resumirDetalle(null)).toBe('');
  });
});
