import { evaluar, ErrorPlecativo, partesDecimales, POSITIVO, PLECATIVO } from './plecativo.js';
import { Editor } from './editor.js';
import * as sonido from './sonido.js';
import { resolverTexto } from './ecuaciones.js';

const $ = (id) => document.getElementById(id);
const el = {
  expresion: $('expresion'),
  caja: $('expresion-caja'),
  resultado: $('resultado'),
  extra: $('extra'),
  pantalla: $('pantalla'),
  aguja: $('aguja'),
  cientifico: $('cientifico'),
  btnModo: $('btn-modo'),
  btnVibrar: $('btn-vibrar'),
  btnSonido: $('btn-sonido'),
  historial: $('historial'),
  historialVacio: $('historial-vacio'),
  hoja: $('hoja-historial'),
  hojaFondo: $('hoja-fondo'),
  toasts: $('toasts'),
  particulas: $('particulas'),
  pantallaEcu: $('pantalla-ecu'),
  ecuExpresion: $('ecu-expresion'),
  ecuCaja: $('ecu-caja'),
  soluciones: $('soluciones'),
  ecuExtra: $('ecu-extra'),
};

const COLORES = ['#1f7a4a', '#cc3a1f', '#2b3fcf'];
const TINTA = '#1d1b17';
const CLASE_SIGNO = ['s-pos', 's-neg', 's-plec'];
const SIMBOLO_VISIBLE = ['+', '−', '|'];

// ---------------------------------------------------------------------------
// Estado y almacenamiento

const guardado = {
  leer(clave, defecto) {
    try {
      const v = JSON.parse(localStorage.getItem('plecativa-' + clave));
      return v ?? defecto;
    } catch {
      return defecto;
    }
  },
  escribir(clave, valor) {
    try { localStorage.setItem('plecativa-' + clave, JSON.stringify(valor)); } catch { /* modo privado */ }
  },
};

const editor = new Editor();
const estado = {
  ultimo: null, // último resultado (Plecativo)
  recienCalculado: false, // se acaba de pulsar "=" y se muestra el resultado
  decimal: false, // ver el resultado en decimal en vez de fracción
  vibracion: guardado.leer('vibracion', true),
  sonido: guardado.leer('sonido', true),
  cientifica: guardado.leer('cientifica', false),
  logros: new Set(guardado.leer('logros', [])),
  historial: [],
};
{
  const h = guardado.leer('historial', []);
  estado.historial = Array.isArray(h) ? h.filter((e) => Array.isArray(e?.arbol) && typeof e?.res === 'string') : [];
}

// ---------------------------------------------------------------------------
// Vibración
// Android: navigator.vibrate() con patrones.
// iPhone: Safari no tiene navigator.vibrate y desde iOS 26.5 ignora los toques
// lanzados por código. Lo único que funciona es que el dedo pulse de verdad un
// interruptor nativo (<input type="checkbox" switch>): cada botón lleva encima
// una etiqueta invisible que lo activa y produce el «tic» del sistema.

const PATRONES = {
  tecla: 8,
  fuerte: 14,
  igual: [12, 40, 22],
  plec: [18, 45, 18, 45, 40],
  error: [45, 55, 45],
};
const vibraAndroid = typeof navigator.vibrate === 'function';
const hapticaIOS = !vibraAndroid
  && (/iP(hone|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1))
  && 'switch' in HTMLInputElement.prototype;

function vibrar(tipo) {
  if (!estado.vibracion || !vibraAndroid) return;
  try { navigator.vibrate(PATRONES[tipo] ?? 8); } catch { /* sin permiso */ }
}

// Pone la capa háptica sobre un botón. El clic de la etiqueta llega al botón
// de forma natural; el del interruptor se para para no contar dos veces.
function haptico(boton) {
  if (!hapticaIOS || boton.querySelector(':scope > .haptico-capa')) return;
  const capa = document.createElement('label');
  capa.className = 'haptico-capa';
  capa.setAttribute('aria-hidden', 'true');
  const sw = document.createElement('input');
  sw.type = 'checkbox';
  sw.setAttribute('switch', '');
  sw.tabIndex = -1;
  sw.addEventListener('click', (ev) => ev.stopPropagation());
  sw.addEventListener('change', (ev) => ev.stopPropagation());
  capa.append(sw);
  const pos = getComputedStyle(boton).position;
  if (!pos || pos === 'static') boton.style.position = 'relative';
  boton.append(capa);
}

// ---------------------------------------------------------------------------
// Dibujar resultado

function texto(etiqueta, clase, contenido) {
  const n = document.createElement(etiqueta);
  if (clase) n.className = clase;
  if (contenido !== undefined) n.textContent = contenido;
  return n;
}

const conComa = (s) => s.replace('.', ',');

// Nodos DOM para un número plecativo (fracción apilada o decimal).
function nodosNumero(p, { decimal = false } = {}) {
  const partes = [];
  if (p.esCero()) return [texto('span', '', '0')];
  const m = p.magnitud;
  let aproximado = !m.exacta;
  let cuerpo;
  if (m.exacta && m.d === 1n && m.n.toString().length <= 15) {
    cuerpo = [texto('span', '', m.n.toString())];
  } else if (m.exacta && m.d !== 1n && !decimal && m.n.toString().length + m.d.toString().length <= 24) {
    const f = texto('span', 'ex-frac');
    f.append(texto('span', 'ex-num', m.n.toString()), texto('span', 'ex-den', m.d.toString()));
    cuerpo = [f];
  } else {
    const { mantisa, exponente } = partesDecimales(m);
    // Un decimal exacto que cabe entero no es aproximado (p. ej. 3/4 = 0,75).
    if (m.exacta && (exponente !== 0 || !decimalExacto(m, mantisa))) aproximado = true;
    cuerpo = [texto('span', '', conComa(mantisa))];
    if (exponente) {
      const e = texto('span', '', '×10');
      e.append(texto('sup', '', String(exponente).replace('-', '−')));
      cuerpo.push(e);
    }
  }
  if (aproximado) partes.push(texto('span', 'r-aprox', '≈'));
  partes.push(texto('span', 'r-signo ' + CLASE_SIGNO[p.signo], SIMBOLO_VISIBLE[p.signo]));
  partes.push(...cuerpo);
  return partes;
}

// ¿La fracción m se escribe exactamente como "mantisa"?
function decimalExacto(m, mantisa) {
  const [ent, dec = ''] = mantisa.split('.');
  const n = BigInt(ent + dec);
  const d = 10n ** BigInt(dec.length);
  return n * m.d === m.n * d;
}

function esFraccion(p) {
  return p && p.magnitud.exacta && p.magnitud.d !== 1n;
}

function pintarResultado(p, { previa = false, animar = false } = {}) {
  el.resultado.classList.toggle('previa', previa);
  el.resultado.replaceChildren(...(p ? nodosNumero(p, { decimal: estado.decimal && !previa }) : []));
  if (!p && !previa) el.resultado.textContent = '0';
  if (animar) {
    el.resultado.classList.remove('pop');
    void el.resultado.offsetWidth;
    el.resultado.classList.add('pop');
  }
}

function pintarExpresion() {
  el.pantalla.classList.toggle('calculado', estado.recienCalculado);
  editor.dibujar(el.expresion, { conCursor: !estado.recienCalculado });
  const cursor = el.expresion.querySelector('.ex-cursor');
  if (cursor) cursor.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  else el.caja.scrollLeft = el.caja.scrollWidth;
}

// Vista previa mientras se escribe (sin mostrar errores).
function actualizar() {
  pintarExpresion();
  if (estado.recienCalculado) return;
  el.pantalla.classList.remove('error');
  el.extra.replaceChildren();
  if (editor.estaVacio()) {
    pintarResultado(null);
    return;
  }
  try {
    const r = evaluar(editor.aTexto(), { ans: estado.ultimo });
    pintarResultado(r, { previa: true });
  } catch {
    pintarResultado(null, { previa: true });
  }
}

// ---------------------------------------------------------------------------
// Efectos

let anguloAguja = 0;
function moverAguja(p) {
  if (!p || p.esCero()) {
    el.aguja.style.opacity = '0.25';
    el.aguja.style.transform = `rotate(${anguloAguja}deg) scale(0.4)`;
    el.aguja.style.color = 'var(--texto)';
    return;
  }
  // + a 0°, − a 120°, | a 240° (en pantalla, hacia arriba es ángulo negativo).
  const objetivo = -120 * p.signo;
  let delta = (((objetivo - anguloAguja) % 360) + 540) % 360 - 180;
  anguloAguja += delta;
  el.aguja.style.opacity = '1';
  el.aguja.style.transform = `rotate(${anguloAguja}deg)`;
  el.aguja.style.color = COLORES[p.signo];
}

// Franja lateral de la pantalla con el color del último resultado.
function colorFondo(p, pantalla = el.pantalla) {
  pantalla.style.setProperty('--franja', p && !p.esCero() ? COLORES[p.signo] : 'transparent');
}

function explotar(origen, colores, cantidad) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const caja = origen.getBoundingClientRect();
  const x0 = caja.right - Math.min(caja.width, 120) / 2;
  const y0 = caja.top + caja.height / 2;
  for (let i = 0; i < cantidad; i++) {
    const p = document.createElement('span');
    p.className = 'particula';
    const ang = Math.random() * Math.PI * 2;
    const dist = 60 + Math.random() * 170;
    const tam = 5 + Math.random() * 8;
    p.style.cssText = `left:${x0}px;top:${y0}px;--x:${Math.cos(ang) * dist}px;--y:${Math.sin(ang) * dist + 40}px;` +
      `--t:${tam}px;--r:${Math.random() < 0.5 ? '50%' : '3px'};--c:${colores[i % colores.length]};` +
      `--d:${600 + Math.random() * 600}ms;--g:${Math.random() * 720 - 360}deg`;
    el.particulas.append(p);
    p.addEventListener('animationend', () => p.remove());
  }
}

const FRASES_PLEC = ['PLECATIVO', 'TERCER TIPO', '|PLECATIVO|'];
function letrero(textoLetrero, pantalla = el.pantalla) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const caja = pantalla.getBoundingClientRect();
  const l = texto('div', 'letrero', textoLetrero);
  l.style.left = caja.left + caja.width / 2 + 'px';
  l.style.top = caja.top + caja.height / 2 + 'px';
  el.particulas.append(l);
  l.addEventListener('animationend', () => l.remove());
}

// Los avisos salen de uno en uno.
let colaAvisos = Promise.resolve();
function toast(titulo, detalle) {
  colaAvisos = colaAvisos.then(() => new Promise((listo) => {
    mostrarAviso(titulo, detalle);
    setTimeout(listo, 2300);
  }));
}

function mostrarAviso(titulo, detalle) {
  const t = texto('div', 'toast');
  const cuerpo = texto('div');
  cuerpo.append(texto('span', '', titulo));
  if (detalle) cuerpo.append(texto('small', '', detalle));
  t.append(cuerpo);
  el.toasts.append(t);
  setTimeout(() => t.remove(), 2700);
}

// Avisos que salen una sola vez, la primera vez que aparece cada regla.
const LOGROS = {
  plec: ['Tu primer plecativo', 'El tercer tipo de número'],
  menosmenos: ['Negativo × negativo', 'da plecativo'],
  anulados: ['Se anularon', 'Cada número tiene dos opuestos'],
  raiz: ['Raíz de un no positivo', 'Aquí también tiene solución'],
  fraccion: ['Resultado exacto', 'Toca el resultado para verlo en decimal'],
};

function logro(id) {
  if (estado.logros.has(id)) return;
  estado.logros.add(id);
  guardado.escribir('logros', [...estado.logros]);
  const [titulo, detalle] = LOGROS[id];
  setTimeout(() => {
    toast(titulo, detalle);
    sonido.logro();
    vibrar('plec');
  }, 350);
}

function comprobarLogros(textoExpr, r) {
  if (r.signo === PLECATIVO && !r.esCero()) logro('plec');
  if (r.signo === PLECATIVO && /-[^|+]*×\s*\(?-/.test(textoExpr)) logro('menosmenos');
  if (r.esCero() && /\d/.test(textoExpr) && /[|]/.test(textoExpr) && /[+\-|]\s*\(?\s*[+\-|]?\d/.test(textoExpr)) logro('anulados');
  if (/√|raiz/.test(textoExpr) && r.signo !== POSITIVO) logro('raiz');
  if (esFraccion(r)) logro('fraccion');
}

// ---------------------------------------------------------------------------
// Calcular

function calcular() {
  if (estado.recienCalculado || editor.estaVacio()) return;
  const textoExpr = editor.aTexto();
  let r;
  try {
    r = evaluar(textoExpr, { ans: estado.ultimo });
  } catch (err) {
    if (!(err instanceof ErrorPlecativo)) throw err;
    mostrarError(err.message);
    return;
  }
  const anterior = estado.ultimo;
  estado.ultimo = r;
  estado.recienCalculado = true;
  estado.decimal = false;

  pintarExpresion();
  pintarResultado(r, { animar: true });
  el.pantalla.classList.remove('error');
  mostrarOtrasRaices();
  moverAguja(r);
  colorFondo(r);

  const plec = r.signo === PLECATIVO && !r.esCero();
  explotar(el.resultado, plec ? [COLORES[2], '#18258a', '#8a96ee'] : [r.esCero() ? TINTA : COLORES[r.signo], TINTA], plec ? 24 : 10);
  if (plec) letrero(FRASES_PLEC[Math.floor(Math.random() * FRASES_PLEC.length)]);
  vibrar(plec ? 'plec' : 'igual');
  if (r.esCero()) sonido.cero();
  else sonido.igual(r.signo);
  sacudir(r.esCero() ? TINTA : COLORES[r.signo]);

  anotarHistorial(anterior, r);
  comprobarLogros(textoExpr, r);
}

function mostrarError(mensaje) {
  el.extra.replaceChildren(texto('span', 'error-txt', mensaje));
  el.pantalla.classList.remove('temblar');
  void el.pantalla.offsetWidth;
  el.pantalla.classList.add('temblar', 'error');
  vibrar('error');
  sonido.error();
}

// Si la operación es una raíz con índice múltiplo de 3, hay tres soluciones.
function mostrarOtrasRaices() {
  el.extra.replaceChildren();
  const raiz = editor.raiz;
  if (raiz.length !== 1 || raiz[0].t !== 'raiz' || raiz[0].i === null) return;
  try {
    const indiceTxt = editor.aTexto(raiz[0].i);
    const k = Number(evaluar(indiceTxt).toString().replace('+', ''));
    if (!Number.isInteger(k) || k % 3 !== 0) return;
    const todas = evaluar(editor.aTexto(raiz[0].b), { ans: estado.ultimo }).raices(k);
    if (todas.length < 2) return;
    const linea = texto('span', 'otras', 'También valen: ');
    todas.slice(1).forEach((p, i) => {
      if (i) linea.append(' y ');
      const b = texto('b', CLASE_SIGNO[p.signo]);
      b.append(...nodosNumero(p));
      linea.append(b);
    });
    el.extra.append(linea);
  } catch { /* nada que mostrar */ }
}

// ---------------------------------------------------------------------------
// Historial

const MAX_HISTORIAL = 30;

function anotarHistorial(ansAnterior, r) {
  const arbol = ansAnterior ? editor.fijarAns(ansAnterior.aExpresion()) : editor.exportar();
  estado.historial.unshift({ arbol, res: r.toString(), signo: r.signo, exacto: r.exacto });
  estado.historial = estado.historial.slice(0, MAX_HISTORIAL);
  guardado.escribir('historial', estado.historial);
}

function pintarHistorial() {
  const temporal = new Editor();
  el.historial.replaceChildren(...estado.historial.map((entrada) => {
    const li = document.createElement('li');
    const b = texto('button', 'fila-historial');
    const exp = texto('span', 'h-exp');
    try {
      temporal.importar(entrada.arbol);
      temporal.dibujar(exp, { conCursor: false });
    } catch {
      exp.textContent = '?';
    }
    const res = texto('span', 'h-res ' + (CLASE_SIGNO[entrada.signo] ?? ''));
    res.textContent = '= ' + (entrada.exacto === false ? '≈ ' : '') + conComa(entrada.res).replace('-', '−');
    b.append(exp, res);
    b.addEventListener('click', () => {
      try {
        editor.importar(entrada.arbol);
      } catch {
        return;
      }
      estado.recienCalculado = false;
      cerrarHistorial();
      vibrar('tecla');
      sonido.funcion();
      actualizar();
    });
    haptico(b);
    li.append(b);
    return li;
  }));
  el.historialVacio.hidden = estado.historial.length > 0;
  $('limpiar-historial').hidden = estado.historial.length === 0;
}

function abrirHistorial() {
  pintarHistorial();
  el.hoja.hidden = false;
  el.hojaFondo.hidden = false;
}

function cerrarHistorial() {
  el.hoja.hidden = true;
  el.hojaFondo.hidden = true;
}

// ---------------------------------------------------------------------------
// Teclas

// Al empezar a escribir tras "=": un número empieza de cero; una operación sigue con Ans.
function empezarNuevo() {
  if (estado.recienCalculado) {
    editor.limpiar();
    estado.recienCalculado = false;
  }
}
function seguirConAns() {
  if (estado.recienCalculado) {
    editor.limpiar();
    editor.ans();
    estado.recienCalculado = false;
  }
}

function pulsar(k) {
  switch (k) {
    case '=': calcular(); return;
    case 'ac':
      editor.limpiar();
      estado.recienCalculado = false;
      break;
    case 'borrar':
      if (estado.recienCalculado) estado.recienCalculado = false;
      else editor.borrar();
      break;
    case 'izq': estado.recienCalculado = false; editor.izquierda(); break;
    case 'der': estado.recienCalculado = false; editor.derecha(); break;
    case 'sd':
      if (estado.recienCalculado && esFraccion(estado.ultimo)) {
        estado.decimal = !estado.decimal;
        pintarResultado(estado.ultimo, { animar: true });
      }
      return;
    case '+': case '-': case '|': case '×': case '÷':
      seguirConAns();
      editor.caracter(k);
      break;
    case 'pot2': seguirConAns(); editor.potencia('2'); break;
    case 'pot3': seguirConAns(); editor.potencia('3'); break;
    case 'inv': seguirConAns(); editor.potencia('-1'); break;
    case 'potn': seguirConAns(); editor.potencia(); break;
    case 'raiz2': empezarNuevo(); editor.raizN(null); break;
    case 'raiz3': empezarNuevo(); editor.raizN('3'); break;
    case 'raizn': empezarNuevo(); editor.raizN(''); break;
    case 'frac': empezarNuevo(); editor.fraccion(); break;
    case 'pi': empezarNuevo(); editor.caracter('π'); break;
    case 'ans':
      if (!estado.ultimo) return;
      empezarNuevo();
      editor.ans();
      break;
    case ')':
      estado.recienCalculado = false;
      editor.caracter(')');
      break;
    default:
      if (/^[0-9.(]$/.test(k)) {
        empezarNuevo();
        editor.caracter(k);
      } else return;
  }
  actualizar();
}

// Sonido de cada tecla según su tipo.
function sonarTecla(k) {
  if (k === '=') return; // suena al calcular
  if (/^[0-9]$/.test(k)) sonido.cifra(k);
  else if (k === '+' || k === '-' || k === '|') sonido.signo(k);
  else if (k === 'borrar') sonido.borrar();
  else if (k === 'ac') sonido.todoFuera();
  else if (k === '×' || k === '÷' || k === '(' || k === ')' || k === '.') sonido.madera();
  else sonido.funcion();
}

function brillar(boton) {
  boton.classList.remove('brilla');
  void boton.offsetWidth;
  boton.classList.add('brilla');
}

// El carácter recién escrito cae con un rebote.
function caerUltimo(contenedor = el.expresion) {
  const c = contenedor.querySelector('.ex-cursor')?.previousElementSibling;
  if (c?.classList.contains('ex-c')) c.classList.add('ultimo-car');
}

// Golpe de pantalla y destello del color del resultado.
function sacudir(color, p = el.pantalla) {
  p.style.setProperty('--destello', color);
  p.classList.remove('destello', 'golpe');
  void p.offsetWidth;
  p.classList.add('destello', 'golpe');
}

function ripple(boton, ev) {
  const caja = boton.getBoundingClientRect();
  const o = texto('span', 'onda');
  o.style.left = (ev.clientX ?? caja.left + caja.width / 2) - caja.left + 'px';
  o.style.top = (ev.clientY ?? caja.top + caja.height / 2) - caja.top + 'px';
  boton.append(o);
  o.addEventListener('animationend', () => o.remove());
}

for (const teclado of document.querySelectorAll('.teclado')) {
  teclado.addEventListener('pointerdown', (ev) => {
    const b = ev.target.closest('.tecla');
    if (!b) return;
    b.classList.add('pulsada');
    ripple(b, ev);
  });
  const soltar = (ev) => ev.target.closest?.('.tecla')?.classList.remove('pulsada');
  for (const tipo of ['pointerup', 'pointercancel', 'pointerout']) teclado.addEventListener(tipo, soltar);
  teclado.addEventListener('click', (ev) => {
    const b = ev.target.closest('.tecla');
    if (!b) return;
    const k = b.dataset.k;
    if (k !== '=') vibrar(k === 'ac' || k === 'borrar' ? 'fuerte' : 'tecla');
    brillar(b);
    if (teclado.dataset.destino === 'ecu') {
      if (k !== 'resolver') sonarTecla(k === '=' ? '×' : k);
      pulsarEcu(k);
      if (/^[0-9.()+\-|×÷x=]$/.test(k)) caerUltimo(el.ecuExpresion);
      return;
    }
    sonarTecla(k);
    pulsar(k);
    if (/^[0-9.()+\-|×÷π]$/.test(k) || k === 'pi') caerUltimo();
  });
  teclado.addEventListener('contextmenu', (ev) => ev.preventDefault());
}

// Flechas de la pantalla
for (const f of document.querySelectorAll('.flecha')) {
  f.addEventListener('pointerdown', () => f.classList.add('pulsada'));
  for (const tipo of ['pointerup', 'pointercancel', 'pointerout']) f.addEventListener(tipo, () => f.classList.remove('pulsada'));
  f.addEventListener('click', (ev) => {
    ev.stopPropagation();
    vibrar('tecla');
    sonido.madera();
    if (f.closest('#ecu')) pulsarEcu(f.dataset.k);
    else pulsar(f.dataset.k);
  });
}

// Tocar la operación coloca el cursor.
el.caja.addEventListener('click', (ev) => {
  if (estado.recienCalculado) estado.recienCalculado = false;
  if (!editor.tocar(ev.target, ev.clientX)) editor.alFinal();
  vibrar('tecla');
  sonido.madera();
  actualizar();
});

// Tocar el resultado cambia entre fracción y decimal.
el.resultado.addEventListener('click', () => {
  if (estado.recienCalculado && esFraccion(estado.ultimo)) {
    vibrar('tecla');
    sonido.funcion();
    pulsar('sd');
  }
});

// Teclado físico (ordenador)
document.addEventListener('keydown', (ev) => {
  if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
  if (!$('ecu').hidden) {
    const mapaEcu = {
      Enter: 'resolver', '=': '=', Backspace: 'borrar', Escape: 'ac', Delete: 'ac',
      ArrowLeft: 'izq', ArrowRight: 'der', '*': '×', x: 'x', X: 'x', '/': '÷', ':': '÷',
      ',': '.', '|': '|', '+': '+', '-': '-', r: 'raiz2', f: 'frac',
    };
    const k = mapaEcu[ev.key] ?? (/^[0-9.()]$/.test(ev.key) ? ev.key : null);
    if (!k) return;
    ev.preventDefault();
    pulsarEcu(k);
    return;
  }
  if ($('calc').hidden || !el.hoja.hidden) {
    if (ev.key === 'Escape') cerrarHistorial();
    return;
  }
  const mapa = {
    Enter: '=', '=': '=', Backspace: 'borrar', Escape: 'ac', Delete: 'ac',
    ArrowLeft: 'izq', ArrowRight: 'der', '*': '×', x: '×', '/': '÷', ':': '÷',
    ',': '.', '^': 'potn', '|': '|', '+': '+', '-': '-', p: 'pi', r: 'raiz2', f: 'frac',
  };
  const k = mapa[ev.key] ?? (/^[0-9.()]$/.test(ev.key) ? ev.key : null);
  if (!k) return;
  ev.preventDefault();
  const boton = document.querySelector(`.tecla[data-k="${CSS.escape(k)}"]`);
  if (boton) {
    boton.classList.add('pulsada');
    setTimeout(() => boton.classList.remove('pulsada'), 110);
  }
  pulsar(k);
});


// ---------------------------------------------------------------------------
// Ecuaciones

const editorEcu = new Editor();
const ecu = { resuelta: false };
const PISTA_ECU = 'Escribe una ecuación con x y pulsa Resolver';

function pintarEcuacion() {
  editorEcu.dibujar(el.ecuExpresion, { conCursor: true });
  const cursor = el.ecuExpresion.querySelector('.ex-cursor');
  if (cursor) cursor.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

function limpiarSoluciones() {
  ecu.resuelta = false;
  el.pantallaEcu.classList.remove('error');
  el.ecuExtra.replaceChildren();
  el.soluciones.replaceChildren(texto('span', 'pista', editorEcu.estaVacio() ? PISTA_ECU : ''));
  colorFondo(null, el.pantallaEcu);
}

function pulsarEcu(k) {
  switch (k) {
    case 'resolver': resolverEcuacion(); return;
    case 'ac': editorEcu.limpiar(); break;
    case 'borrar': editorEcu.borrar(); break;
    case 'izq': editorEcu.izquierda(); break;
    case 'der': editorEcu.derecha(); break;
    case 'pot2': editorEcu.potencia('2'); break;
    case 'raiz2': editorEcu.raizN(null); break;
    case 'frac': editorEcu.fraccion(); break;
    default:
      if (/^[0-9.()+\-|×÷x=]$/.test(k)) editorEcu.caracter(k);
      else return;
  }
  pintarEcuacion();
  limpiarSoluciones();
}

function errorEcuacion(mensaje) {
  el.soluciones.replaceChildren();
  el.ecuExtra.replaceChildren(texto('span', 'error-txt', mensaje));
  el.pantallaEcu.classList.remove('temblar');
  void el.pantallaEcu.offsetWidth;
  el.pantallaEcu.classList.add('temblar', 'error');
  vibrar('error');
  sonido.error();
}

const NOMBRE_SIGNO = ['positivos', 'negativos', 'plecativos'];
const cifra = (v) => conComa(Number(v.toPrecision(6)).toString());

function resolverEcuacion() {
  if (editorEcu.estaVacio()) { errorEcuacion('Escribe primero una ecuación.'); return; }
  // El "=" de la ecuación tiene que estar fuera de fracciones, raíces y potencias.
  const iguales = editorEcu.raiz.filter((n) => n.t === 'c' && n.v === '=').length;
  const texto_ = editorEcu.aTexto();
  if ((texto_.match(/=/g) ?? []).length !== iguales) { errorEcuacion('El = tiene que ir fuera de fracciones y raíces.'); return; }
  let r;
  try {
    r = resolverTexto(texto_);
  } catch (err) {
    if (!(err instanceof ErrorPlecativo)) throw err;
    errorEcuacion(err.message);
    return;
  }
  ecu.resuelta = true;
  el.pantallaEcu.classList.remove('error');
  const nodos = [];
  if (r.todos) {
    nodos.push(texto('span', 'ninguna', 'Cualquier número es solución'));
  } else {
    r.soluciones.forEach((s, i) => {
      const sol = texto('span', 'sol entra');
      sol.style.animationDelay = i * 70 + 'ms';
      sol.append(texto('span', 'sol-x', 'x'), texto('span', 'sol-igual', ' = '), ...nodosNumero(s.x));
      nodos.push(sol);
    });
    if (!nodos.length && !r.intervalos.length) nodos.push(texto('span', 'ninguna', 'No tiene solución'));
  }
  el.soluciones.replaceChildren(...nodos);

  // Línea de abajo: comprobación o explicación.
  const extra = [];
  if (!r.todos) {
    for (const t of r.intervalos) {
      extra.push(`Todos los ${NOMBRE_SIGNO[t.signo]} ` +
        (t.desde <= 1.01e-6 && t.hasta >= 0.99e6 ? '' : `entre ${cifra(t.desde)} y ${cifra(t.hasta)} `) + 'son solución.');
    }
    if (r.soluciones.length === 1 && !r.intervalos.length) {
      extra.push(r.soluciones[0].exacta ? 'Comprobado: los dos lados valen ' : 'Los dos lados valen ');
    } else if (r.soluciones.length > 1) {
      extra.push(`${r.soluciones.length} soluciones`);
    } else if (!r.soluciones.length && !r.intervalos.length) {
      extra.push('Ningún x entre 0,000001 y 1 000 000 la cumple.');
    }
  }
  const linea = texto('span', 'otras', extra.join(' '));
  if (r.soluciones.length === 1 && !r.intervalos.length && !r.todos) {
    const b = texto('b', CLASE_SIGNO[r.soluciones[0].valor.signo]);
    b.append(...nodosNumero(r.soluciones[0].valor));
    linea.append(b);
  }
  el.ecuExtra.replaceChildren(linea);

  const principal = r.soluciones[0]?.x;
  colorFondo(principal ?? null, el.pantallaEcu);
  if (r.soluciones.length || r.intervalos.length || r.todos) {
    const color = principal && !principal.esCero() ? COLORES[principal.signo] : TINTA;
    sacudir(color, el.pantallaEcu);
    explotar(el.soluciones, [color, TINTA], 6 + 4 * r.soluciones.length);
    if (principal && !principal.esCero()) sonido.igual(principal.signo);
    else sonido.cero();
    vibrar(r.soluciones.some((s) => s.x.signo === PLECATIVO && !s.x.esCero()) ? 'plec' : 'igual');
  } else {
    sonido.error();
    vibrar('error');
  }
}

// Tocar la ecuación coloca el cursor.
el.ecuCaja.addEventListener('click', (ev) => {
  if (!editorEcu.tocar(ev.target, ev.clientX)) editorEcu.alFinal();
  vibrar('tecla');
  sonido.madera();
  pintarEcuacion();
});

// ---------------------------------------------------------------------------
// Ajustes, historial y pestañas

function aplicarModo() {
  el.cientifico.hidden = !estado.cientifica;
  $('calc').classList.toggle('modo-cientifico', estado.cientifica);
  el.btnModo.setAttribute('aria-pressed', String(estado.cientifica));
}
el.btnModo.addEventListener('click', () => {
  estado.cientifica = !estado.cientifica;
  guardado.escribir('cientifica', estado.cientifica);
  aplicarModo();
  vibrar('fuerte');
  sonido.interruptor(estado.cientifica);
});

function aplicarVibracion() {
  el.btnVibrar.setAttribute('aria-pressed', String(estado.vibracion));
  el.btnVibrar.setAttribute('aria-label', estado.vibracion ? 'Vibración activada' : 'Vibración desactivada');
  document.body.classList.toggle('sin-haptica', !estado.vibracion);
}

function aplicarSonido() {
  sonido.setActivo(estado.sonido);
  el.btnSonido.setAttribute('aria-pressed', String(estado.sonido));
  el.btnSonido.setAttribute('aria-label', estado.sonido ? 'Sonido activado' : 'Sonido desactivado');
}
el.btnSonido.addEventListener('click', () => {
  estado.sonido = !estado.sonido;
  guardado.escribir('sonido', estado.sonido);
  aplicarSonido();
  sonido.desbloquear();
  sonido.interruptor(true);
  vibrar('igual');
  toast(estado.sonido ? 'Sonido activado' : 'Sonido desactivado');
});
el.btnVibrar.addEventListener('click', () => {
  estado.vibracion = !estado.vibracion;
  guardado.escribir('vibracion', estado.vibracion);
  aplicarVibracion();
  vibrar('igual');
  sonido.interruptor(estado.vibracion);
  toast(estado.vibracion ? 'Vibración activada' : 'Vibración desactivada');
});

$('btn-historial').addEventListener('click', () => { vibrar('tecla'); sonido.abrir(); abrirHistorial(); });
el.hojaFondo.addEventListener('click', cerrarHistorial);
$('limpiar-historial').addEventListener('click', () => {
  estado.historial = [];
  guardado.escribir('historial', []);
  vibrar('fuerte');
  sonido.todoFuera();
  pintarHistorial();
});

const PESTANAS = ['calc', 'ecu', 'que', 'como'];
function irA(id, { animar = true } = {}) {
  if (!PESTANAS.includes(id)) id = 'calc';
  for (const p of PESTANAS) {
    const seccion = $(p);
    const activa = p === id;
    seccion.hidden = !activa;
    seccion.classList.toggle('activa', activa);
    if (activa && animar) {
      seccion.classList.remove('entrar');
      void seccion.offsetWidth;
      seccion.classList.add('entrar');
    }
  }
  for (const tab of document.querySelectorAll('.tab')) {
    const activa = tab.dataset.tab === id;
    tab.classList.toggle('activa', activa);
    if (activa) tab.setAttribute('aria-current', 'page');
    else tab.removeAttribute('aria-current');
  }
  history.replaceState(null, '', id === 'calc' ? location.pathname : '#' + id);
}
for (const tab of document.querySelectorAll('.tab')) {
  tab.addEventListener('click', () => {
    vibrar('tecla');
    sonido.pestana();
    irA(tab.dataset.tab);
    if (tab.dataset.tab !== 'calc') $(tab.dataset.tab).scrollTop = 0;
  });
}

// ---------------------------------------------------------------------------
// Inicio

aplicarModo();
aplicarVibracion();
aplicarSonido();
for (const b of document.querySelectorAll('.tecla, .flecha, .tab, .barra-acciones button, #limpiar-historial')) haptico(b);
// El audio solo puede empezar tras un gesto del usuario.
for (const tipo of ['pointerdown', 'touchend', 'keydown']) document.addEventListener(tipo, () => sonido.desbloquear(), { capture: true, passive: true });
irA(location.hash.slice(1), { animar: false });
moverAguja(null);
actualizar();
pintarEcuacion();
limpiarSoluciones();
