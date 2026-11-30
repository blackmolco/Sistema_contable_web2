// Cada direccion /api/... que pide la web tiene que existir en el servidor. Las
// pruebas de pantalla usan un servidor de mentira y no detectan una mal escrita.
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const raiz = join(__dirname, '..', '..');

const archivos = (carpeta: string): string[] => readdirSync(carpeta, { withFileTypes: true }).flatMap((d) => {
  const ruta = join(carpeta, d.name);
  if (d.isDirectory()) return archivos(ruta);
  return /\.tsx?$/.test(d.name) && !/\.test\./.test(d.name) ? [ruta] : [];
});

const servidor = readFileSync(join(raiz, 'backend', 'app.js'), 'utf8');
const montadas = [...servidor.matchAll(/app\.(?:use|get|post)\(\s*['"]\/api\/([A-Za-z0-9-]+)/g)].map((m) => m[1]);

describe('direcciones de la API', () => {
  it('todas las que usa la web están montadas en el servidor', () => {
    const faltan = archivos(join(raiz, 'src')).flatMap((archivo) =>
      [...readFileSync(archivo, 'utf8').matchAll(/[`'"}]\/api\/([A-Za-z0-9-]+)/g)]
        .filter((m) => !montadas.includes(m[1]))
        .map((m) => `${m[1]} (${archivo.slice(raiz.length + 1)})`));
    expect([...new Set(faltan)]).toEqual([]);
  });
});
