// Prueba de la interfaz en Chromium con Playwright.
// Uso: node test/navegador.cjs [carpeta-capturas]   (sirve ./public en un puerto local)
//      URL_BASE=https://... node test/navegador.cjs   (prueba el sitio publicado)
const { chromium } = require('playwright');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const RAIZ = path.join(__dirname, '..', 'public');
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const servidor = http.createServer((req, res) => {
  const ruta = path.join(RAIZ, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!ruta.startsWith(RAIZ) || !fs.existsSync(ruta)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TIPOS[path.extname(ruta)] ?? 'application/octet-stream' });
  fs.createReadStream(ruta).pipe(res);
});

(async () => {
  await new Promise((ok) => servidor.listen(0, ok));
  const url = process.env.URL_BASE || `http://localhost:${servidor.address().port}/`;
  const capturas = process.argv[2];
  const proxy = process.env.URL_BASE && process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY } : undefined;
  const navegador = await chromium.launch({ proxy });
  const errores = [];
  try {
    const pagina = await navegador.newPage({ viewport: { width: 1100, height: 900 } });
    pagina.on('console', (m) => m.type() === 'error' && errores.push(m.text()));
    pagina.on('pageerror', (e) => errores.push(e.message));
    await pagina.goto(url);

    const resultado = () => pagina.textContent('#resultado');
    const pulsar = async (...teclas) => { for (const t of teclas) await pagina.click(`#teclado button:text-is("${t}")`); };

    // 1) Con los botones: |3 + 4 = +1
    await pulsar('|', '3', '+', '4', '=');
    assert.equal(await resultado(), '+1');
    assert.equal(await pagina.inputValue('#expresion'), ' | 3 + 4');

    // 2) Ans y borrar: (+1) × -2 → -2
    await pulsar('C', 'Ans', '×', '−', '2', '=');
    assert.equal(await pagina.inputValue('#expresion'), '(+1) ×  - 2');
    assert.equal(await resultado(), '-2');
    await pulsar('⌫');
    assert.equal(await pagina.inputValue('#expresion'), '(+1) ×  -');
    await pulsar('⌫');
    assert.equal(await pagina.inputValue('#expresion'), '(+1) ×');
    await pulsar('⌫');
    assert.equal(await pagina.inputValue('#expresion'), '(+1)');

    // 3) Escribiendo con el teclado
    await pagina.fill('#expresion', '');
    await pagina.type('#expresion', '-2*-3');
    await pagina.keyboard.press('Enter');
    assert.equal(await resultado(), '|6');

    // 4) Potencia y división
    await pagina.fill('#expresion', '-2^2');
    await pagina.keyboard.press('Enter');
    assert.equal(await resultado(), '|4');
    await pagina.fill('#expresion', '+6/-2');
    await pagina.keyboard.press('Enter');
    assert.equal(await resultado(), '|3');

    // 5) Errores visibles y sin excepciones
    await pagina.fill('#expresion', '5 ÷ 0');
    await pagina.keyboard.press('Enter');
    assert.equal(await pagina.isVisible('#error'), true);
    assert.match(await pagina.textContent('#error'), /dividir entre 0/);
    await pagina.fill('#expresion', '(2 + 3');
    await pagina.keyboard.press('Enter');
    assert.match(await pagina.textContent('#error'), /paréntesis/);
    await pagina.fill('#expresion', '2 +');
    assert.equal(await pagina.isVisible('#error'), false, 'la vista previa no muestra errores');

    // 6) Ejemplos y no asociatividad
    await pagina.click('button.ejemplo:text-is("5 + (-3 + |2)")');
    assert.equal(await resultado(), '+4');

    // 7) Historial (persistente) y reutilización
    const filas = await pagina.$$eval('#historial .h-res', (n) => n.map((x) => x.textContent));
    assert.deepEqual(filas.slice(0, 3), ['= +4', '= |3', '= |4']);
    await pagina.reload();
    assert.equal(await pagina.locator('#historial li').count(), 6); // los errores no se guardan
    await pagina.click('#historial li:nth-child(2) button');
    assert.equal(await pagina.inputValue('#expresion'), '+6/-2');
    assert.equal(await resultado(), '|3');

    // 8) Recta: punto pleccativo dibujado en el eje de 240°
    const punto = await pagina.$eval('#recta .punto', (c) => [c.getAttribute('class'), +c.getAttribute('cx'), +c.getAttribute('cy')]);
    assert.equal(punto[0], 'punto c-plec');
    assert.ok(punto[1] < 160 && punto[2] > 150, 'el punto pleccativo va abajo a la izquierda');

    if (capturas) {
      await pagina.fill('#expresion', '|3 + 4');
      await pagina.keyboard.press('Enter');
      await pagina.screenshot({ path: path.join(capturas, 'escritorio.png'), fullPage: true });
    }

    // 9) Móvil
    const movil = await navegador.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    movil.on('pageerror', (e) => errores.push(e.message));
    await movil.goto(url);
    await movil.tap('#teclado button:text-is("−")');
    await movil.tap('#teclado button:text-is("2")');
    await movil.tap('#teclado button:text-is("×")');
    await movil.tap('#teclado button:text-is("−")');
    await movil.tap('#teclado button:text-is("3")');
    await movil.tap('#teclado button:text-is("=")');
    assert.equal(await movil.textContent('#resultado'), '|6');
    const anchoDoc = await movil.evaluate(() => document.documentElement.scrollWidth);
    assert.ok(anchoDoc <= 390, `sin desbordamiento horizontal (ancho ${anchoDoc})`);
    if (capturas) await movil.screenshot({ path: path.join(capturas, 'movil.png'), fullPage: true });

    assert.deepEqual(errores, [], 'sin errores en la consola');
    console.log('Prueba en navegador: todo correcto');
  } finally {
    await navegador.close();
    servidor.close();
  }
})().catch((e) => { console.error(e); process.exitCode = 1; });
