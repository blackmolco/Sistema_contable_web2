import { beforeEach, describe, expect, it, vi } from 'vitest';
import { avisarConexion, alCambiarConexion, hayConexion, pedirConReintentos, SinConexion } from './conexion';

const ok = () => new Response('{}');
const corte = () => Promise.reject(new TypeError('Failed to fetch'));

beforeEach(() => avisarConexion(true));

describe('cortes de internet', () => {
  it('una lectura se repite y se recupera sola', async () => {
    const pedir = vi.fn().mockImplementationOnce(corte).mockImplementationOnce(corte).mockResolvedValue(ok());
    await expect(pedirConReintentos(pedir, 'GET', [0, 0, 0])).resolves.toBeInstanceOf(Response);
    expect(pedir).toHaveBeenCalledTimes(3);
    expect(hayConexion()).toBe(true);
  });

  it('si el corte sigue, avisa que no hay conexión', async () => {
    const avisos: boolean[] = [];
    const dejar = alCambiarConexion((c) => avisos.push(c));
    await expect(pedirConReintentos(corte, 'GET', [0])).rejects.toBeInstanceOf(SinConexion);
    expect(avisos).toEqual([false]);
    dejar();
  });

  it.each(['POST', 'PUT', 'DELETE'])('%s no se repite, para no duplicar', async (metodo) => {
    const pedir = vi.fn().mockImplementation(corte);
    await expect(pedirConReintentos(pedir, metodo, [0, 0])).rejects.toThrow('Sin conexión');
    expect(pedir).toHaveBeenCalledTimes(1);
  });

  it('un error que no es de red pasa tal cual', async () => {
    const pedir = vi.fn().mockRejectedValue(new Error('cancelada'));
    await expect(pedirConReintentos(pedir, 'GET', [0, 0])).rejects.toThrow('cancelada');
    expect(pedir).toHaveBeenCalledTimes(1);
  });
});
