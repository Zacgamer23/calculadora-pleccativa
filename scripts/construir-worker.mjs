// Empaqueta los archivos de public/ dentro de un único Worker (dist/worker.js).
// Así el despliegue no necesita subir recursos estáticos por separado.
import fs from 'node:fs';
import path from 'node:path';

const RAIZ = path.resolve(import.meta.dirname, '..');
const PUBLICO = path.join(RAIZ, 'public');
const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
};

const archivos = {};
for (const nombre of fs.readdirSync(PUBLICO).sort()) {
  const tipo = TIPOS[path.extname(nombre)];
  if (!tipo) throw new Error(`Tipo de archivo no soportado: ${nombre}`);
  archivos['/' + nombre] = { tipo, cuerpo: fs.readFileSync(path.join(PUBLICO, nombre), 'utf8') };
}

const codigo = `// Generado por scripts/construir-worker.mjs: no editar a mano.
const ARCHIVOS = ${JSON.stringify(archivos)};

const CABECERAS = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'content-security-policy': "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
};

export default {
  async fetch(peticion) {
    const url = new URL(peticion.url);
    if (peticion.method !== 'GET' && peticion.method !== 'HEAD') {
      return new Response('Método no permitido', { status: 405, headers: { allow: 'GET, HEAD' } });
    }
    let ruta = url.pathname === '/' ? '/index.html' : url.pathname;
    if (ruta === '/index.html' && url.pathname !== '/') return Response.redirect(url.origin + '/', 301);
    const archivo = ARCHIVOS[ruta];
    const encontrado = Boolean(archivo);
    const { tipo, cuerpo } = archivo ?? ARCHIVOS['/404.html'];
    const cache = tipo.startsWith('text/html') ? 'no-cache' : 'public, max-age=300';
    return new Response(peticion.method === 'HEAD' ? null : cuerpo, {
      status: encontrado ? 200 : 404,
      headers: { 'content-type': tipo, 'cache-control': cache, ...CABECERAS },
    });
  },
};
`;
fs.mkdirSync(path.join(RAIZ, 'dist'), { recursive: true });
fs.writeFileSync(path.join(RAIZ, 'dist', 'worker.js'), codigo);
console.log(`dist/worker.js: ${Object.keys(archivos).length} archivos (${Buffer.byteLength(codigo)} bytes)`);
