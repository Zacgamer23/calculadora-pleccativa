// Prueba de la interfaz en Chromium con Playwright, simulando móviles.
// Uso: node test/navegador.cjs [carpeta-capturas]        (sirve ./public en local)
//      URL_BASE=https://... node test/navegador.cjs        (prueba el sitio publicado)
const { chromium, devices } = require('playwright');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const RAIZ = path.join(__dirname, '..', 'public');
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const servidor = http.createServer((req, res) => {
  const ruta = path.join(RAIZ, decodeURIComponent(req.url.split('?')[0].split('#')[0]).replace(/\/$/, '/index.html'));
  if (!ruta.startsWith(RAIZ) || !fs.existsSync(ruta)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TIPOS[path.extname(ruta)] ?? 'application/octet-stream' });
  fs.createReadStream(ruta).pipe(res);
});

async function probarMovil(navegador, url, dispositivo, capturas, errores) {
  const contexto = await navegador.newContext({ ...devices[dispositivo] });
  const pagina = await contexto.newPage();
  pagina.on('console', (m) => m.type() === 'error' && errores.push(`[${dispositivo}] ${m.text()}`));
  pagina.on('pageerror', (e) => errores.push(`[${dispositivo}] ${e.message}`));
  // Registrar las vibraciones pedidas (navigator.vibrate) para comprobarlas.
  const esIPhone = dispositivo.startsWith('iPhone');
  await pagina.addInitScript((iphone) => {
    window.__vibraciones = [];
    window.__ticsIOS = 0;
    window.__notas = 0;
    if (iphone) {
      // Como Safari en iPhone: sin navigator.vibrate y con <input switch>.
      delete Navigator.prototype.vibrate;
      Object.defineProperty(HTMLInputElement.prototype, 'switch', { get() { return this.hasAttribute('switch'); }, configurable: true });
      addEventListener('change', (e) => { if (e.target.matches?.('input[switch]')) window.__ticsIOS++; }, true);
    } else if ('vibrate' in navigator) navigator.vibrate = (p) => { window.__vibraciones.push(p); return true; };
    const iniciar = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (...a) { window.__notas++; return iniciar.apply(this, a); };
  }, esIPhone);
  await pagina.goto(url);

  const resultado = async () => (await pagina.textContent('#resultado')).replace(/\s+/g, '');
  const extra = async () => (await pagina.textContent('#extra')).trim();
  const tocar = async (...teclas) => {
    for (const k of teclas) await pagina.tap(`[data-k="${k}"]`);
  };
  const igual = async () => { await tocar('='); await pagina.waitForTimeout(30); };

  // 1) |3 + 4 = +1 (ejemplo viral)
  await tocar('|', '3', '+', '4');
  assert.equal(await resultado(), '+1', 'vista previa');
  await igual();
  assert.equal(await resultado(), '+1');
  assert.ok(await pagina.$('#resultado.pop'), 'animación del resultado');

  // 2) Seguir con Ans: × −2 = −2
  await tocar('×', '-', '2');
  assert.match(await pagina.textContent('#expresion'), /Ans×−2/);
  await igual();
  assert.equal(await resultado(), '−2');

  // 3) − × − = plecativo, con letrero y partículas
  await tocar('ac', '-', '2', '×', '-', '3');
  await igual();
  assert.equal(await resultado(), '|6');
  assert.ok(await pagina.$('.letrero'), 'letrero de plecativo');
  assert.ok((await pagina.$$('.particula')).length > 10, 'partículas');

  // 4) Fracciones exactas y cambio a decimal
  await tocar('ac', '1', 'frac', '3', 'der', '+', '1', 'frac', '6');
  await igual();
  assert.equal(await resultado(), '+12', 'una fracción 1/2 se muestra apilada (1 encima de 2)');
  assert.ok(await pagina.$('#resultado .ex-frac'));
  await pagina.tap('#resultado');
  assert.equal(await resultado(), '+0,5');

  // 5) Potencias y raíces
  await tocar('ac', '-', '2', 'pot2');
  await igual();
  assert.equal(await resultado(), '|4');
  assert.ok(await pagina.$('#expresion .ex-pot'), 'el exponente se ve elevado');
  await tocar('ac', 'raiz2', '-', '4');
  await igual();
  assert.equal(await resultado(), '|2');
  assert.ok(await pagina.$('#expresion .ex-radicando'), 'la raíz se dibuja con su barra');

  // 6) Modo científico: raíz cúbica con sus tres soluciones, xʸ con fracción
  await pagina.tap('#btn-modo');
  assert.equal(await pagina.isVisible('#cientifico'), true);
  await tocar('ac', 'raiz3', '8');
  await igual();
  assert.equal(await resultado(), '+2');
  assert.match(await extra(), /También valen: −2 y \|2/);
  await tocar('ac', '8', 'potn', '2', 'frac', '3');
  await igual();
  assert.equal(await resultado(), '+4');
  await tocar('ac', 'pi');
  await igual();
  assert.match(await resultado(), /^≈\+3,14159265359$/);

  // 7) Errores: tiembla, explica y no rompe nada
  await tocar('ac', '5', '÷', '0');
  await igual();
  assert.match(await extra(), /dividir entre 0/);
  assert.ok(await pagina.$('.pantalla.error'));
  await tocar('ac', 'raiz3', '-', '8');
  await igual();
  assert.match(await extra(), /no existe/);

  // 8) Cursor: tocar la operación y borrar
  await tocar('ac', '1', '2', '3');
  await pagina.tap('#expresion .ex-c >> nth=0', { position: { x: 1, y: 5 } });
  await tocar('9');
  assert.match(await pagina.textContent('#expresion'), /^9123$/);
  await tocar('borrar');
  assert.match(await pagina.textContent('#expresion'), /^123$/);

  // 9) Historial: se abre, se recupera una operación
  await pagina.tap('#btn-historial');
  assert.equal(await pagina.isVisible('#hoja-historial'), true);
  const filas = await pagina.$$('.fila-historial');
  assert.ok(filas.length >= 8, `historial con ${filas.length} entradas`);
  await pagina.tap('.fila-historial >> nth=0'); // π
  assert.equal(await pagina.isVisible('#hoja-historial'), false);
  assert.match(await pagina.textContent('#expresion'), /π/);

  // 10) Pestañas
  await pagina.tap('.tab[data-tab="que"]');
  assert.equal(await pagina.isVisible('#que'), true);
  assert.equal(await pagina.isVisible('#calc'), false);
  assert.match(await pagina.textContent('#que h2'), /plecativos/);
  if (capturas) await pagina.screenshot({ path: path.join(capturas, `${dispositivo}-que.png`) });
  await pagina.tap('.tab[data-tab="como"]');
  assert.equal(await pagina.isVisible('#como'), true);
  if (capturas) await pagina.screenshot({ path: path.join(capturas, `${dispositivo}-como.png`) });

  // 10b) Ecuaciones: 3 + x = 1 tiene dos soluciones (−2 y |2)
  await pagina.tap('.tab[data-tab="ecu"]');
  assert.equal(await pagina.isVisible('#ecu'), true);
  const ecu = async (...teclas) => { for (const k of teclas) await pagina.tap(`#ecu [data-k="${k}"]`); };
  const soluciones = async () => (await pagina.textContent('#soluciones')).replace(/\s+/g, '');
  await ecu('3', '+', 'x', '=', '1', 'resolver');
  assert.equal(await soluciones(), 'x=−2x=|2');
  assert.match(await pagina.textContent('#ecu-extra'), /2 soluciones/);
  await ecu('ac', '|', '3', '+', 'x', '=', '1', 'resolver');
  assert.equal(await soluciones(), 'x=+4');
  assert.match(await pagina.textContent('#ecu-extra'), /Comprobado/);
  await ecu('ac', 'x', 'pot2', '=', '-', '4', 'resolver');
  assert.equal(await soluciones(), 'x=|2', 'x² = −4');
  await ecu('ac', 'x', '+', '1', '=', 'x', 'resolver');
  assert.match(await soluciones(), /Notienesolución/);
  await ecu('ac', '2', '+', '3', 'resolver');
  assert.match(await pagina.textContent('#ecu-extra'), /Falta el signo =/);
  const ecuMedidas = await pagina.evaluate(() => ({
    fondo: document.querySelector('#teclado-ecu').getBoundingClientRect().bottom,
    tabs: document.querySelector('.pestanas').getBoundingClientRect().top,
  }));
  assert.ok(ecuMedidas.fondo <= ecuMedidas.tabs + 1, 'el teclado de ecuaciones cabe');
  if (capturas) await pagina.screenshot({ path: path.join(capturas, `${dispositivo}-ecu.png`) });
  await pagina.tap('.tab[data-tab="calc"]');
  assert.equal(await pagina.isVisible('#calc'), true);

  // 11) Diseño: sin desbordes y todo el teclado a la vista sin hacer scroll
  const medidas = await pagina.evaluate(() => {
    const t = document.querySelector('#teclado').getBoundingClientRect();
    const tabs = document.querySelector('.pestanas').getBoundingClientRect();
    return { ancho: document.documentElement.scrollWidth, vw: innerWidth, fondoTeclado: t.bottom, arribaTabs: tabs.top, scroll: document.scrollingElement.scrollHeight, vh: innerHeight };
  });
  assert.ok(medidas.ancho <= medidas.vw, `sin desborde horizontal (${medidas.ancho} > ${medidas.vw})`);
  assert.equal(medidas.vw, devices[dispositivo].viewport.width, 'nada ensancha la página');
  const barra = await pagina.evaluate(() => [...document.querySelectorAll('.barra > *, .barra-acciones > *')].every((e) => e.getBoundingClientRect().right <= innerWidth));
  assert.ok(barra, 'la barra de arriba cabe');
  assert.ok(medidas.fondoTeclado <= medidas.arribaTabs + 1, 'el teclado no queda tapado por las pestañas');
  assert.ok(medidas.scroll <= medidas.vh + 1, 'la calculadora cabe en la pantalla');

  // 12) Vibración (en Android, navigator.vibrate)
  const vibraciones = await pagina.evaluate(() => window.__vibraciones);
  if (await pagina.evaluate(() => 'vibrate' in navigator)) {
    assert.ok(vibraciones.length > 20, 'las teclas vibran');
    await pagina.tap('#btn-vibrar');
    const antes = (await pagina.evaluate(() => window.__vibraciones.length));
    await tocar('7');
    assert.equal(await pagina.evaluate(() => window.__vibraciones.length), antes, 'se puede desactivar');
    await pagina.tap('#btn-vibrar');
  }

  // 13) iPhone: cada toque activa el interruptor nativo una vez (tic háptico)
  //     y el clic llega a la tecla una sola vez.
  if (esIPhone) {
    assert.ok(await pagina.$('.tecla > .haptico-capa input[switch]'), 'capa háptica en las teclas');
    await tocar('ac');
    const tics = await pagina.evaluate(() => window.__ticsIOS);
    await tocar('1', '2', '3');
    assert.equal(await pagina.textContent('#expresion'), '123', 'cada toque escribe una sola vez');
    assert.equal(await pagina.evaluate(() => window.__ticsIOS), tics + 3, 'un tic por toque');
    await pagina.tap('#btn-vibrar');
    await tocar('4');
    assert.equal(await pagina.evaluate(() => window.__ticsIOS), tics + 4, 'sin tics con la vibración desactivada');
    assert.equal(await pagina.textContent('#expresion'), '1234', 'las teclas siguen funcionando sin la capa');
    await pagina.tap('#btn-vibrar');
    await tocar('5');
    assert.equal(await pagina.evaluate(() => window.__ticsIOS), tics + 5, 'vuelve a vibrar');
  } else {
    assert.equal(await pagina.$('.haptico-capa'), null, 'sin capa háptica fuera del iPhone');
  }

  // 14) Sonido: suena al pulsar y se puede silenciar.
  const notas = await pagina.evaluate(() => window.__notas);
  assert.ok(notas > 20, `las teclas suenan (${notas})`);
  await pagina.tap('#btn-sonido');
  assert.equal(await pagina.getAttribute('#btn-sonido', 'aria-pressed'), 'false');
  assert.equal(await pagina.$('.toast, #toasts'), null, 'sin notificaciones');
  const silencio = await pagina.evaluate(() => window.__notas);
  await tocar('ac', '7', '=');
  assert.equal(await pagina.evaluate(() => window.__notas), silencio, 'el sonido se puede quitar');
  await pagina.reload();
  assert.equal(await pagina.getAttribute('#btn-sonido', 'aria-pressed'), 'false', 'se recuerda');
  await pagina.tap('#btn-sonido');

  if (capturas) {
    await tocar('ac', '-', '2', '×', '-', '3');
    await igual();
    await pagina.waitForTimeout(120);
    await pagina.screenshot({ path: path.join(capturas, `${dispositivo}-calc.png`) });
    await tocar('ac', '1', 'frac', '2', 'der', '+', 'raiz2', '3', 'der', '×', '|', '2', 'pot2');
    await pagina.waitForTimeout(700);
    await pagina.screenshot({ path: path.join(capturas, `${dispositivo}-natural.png`) });
  }
  await contexto.close();
}

(async () => {
  await new Promise((ok) => servidor.listen(0, ok));
  const url = process.env.URL_BASE || `http://localhost:${servidor.address().port}/`;
  const capturas = process.argv[2];
  const proxy = process.env.URL_BASE && process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY } : undefined;
  const navegador = await chromium.launch({ proxy });
  const errores = [];
  try {
    for (const dispositivo of ['iPhone 14', 'Pixel 7', 'iPhone SE']) {
      await probarMovil(navegador, url, dispositivo, capturas, errores);
    }
    assert.deepEqual(errores, [], 'sin errores en la consola');
    console.log('Prueba en navegador: todo correcto');
  } finally {
    await navegador.close();
    servidor.close();
  }
})().catch((e) => { console.error(e); process.exitCode = 1; });
