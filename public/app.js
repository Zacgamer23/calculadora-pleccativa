import { evaluar, ErrorPleccativo, SIMBOLOS, NOMBRES, formatearMagnitud } from './pleccativo.js';

const $ = (id) => document.getElementById(id);
const entrada = $('expresion');
const salida = $('resultado');
const caja_error = $('error');
const lista_historial = $('historial');
const historial_vacio = $('historial-vacio');
const svg = $('recta');

const CLAVE_HISTORIAL = 'pleccativa-historial';
const MAX_HISTORIAL = 20;
let ultimo = null; // último resultado confirmado con "="
let historial = cargarHistorial();

// ---------------------------------------------------------------------------
// Edición de la expresión

function insertar(texto) {
  const ini = entrada.selectionStart ?? entrada.value.length;
  const fin = entrada.selectionEnd ?? entrada.value.length;
  entrada.value = entrada.value.slice(0, ini) + texto + entrada.value.slice(fin);
  const pos = ini + texto.length;
  entrada.setSelectionRange(pos, pos);
  actualizar();
}

function borrarUno() {
  const ini = entrada.selectionStart ?? entrada.value.length;
  const fin = entrada.selectionEnd ?? entrada.value.length;
  if (ini !== fin) {
    entrada.value = entrada.value.slice(0, ini) + entrada.value.slice(fin);
    entrada.setSelectionRange(ini, ini);
  } else if (ini > 0) {
    // Borra un carácter visible y los espacios que lo rodean
    // (los botones de operador insertan " × " con espacios).
    const v = entrada.value;
    let corte = ini;
    while (corte > 0 && v[corte - 1] === ' ') corte--;
    if (corte > 0) corte--;
    while (corte > 0 && v[corte - 1] === ' ') corte--;
    entrada.value = v.slice(0, corte) + v.slice(ini);
    entrada.setSelectionRange(corte, corte);
  }
  actualizar();
}

function borrarTodo() {
  entrada.value = '';
  actualizar();
}

// ---------------------------------------------------------------------------
// Cálculo

function mostrarError(err) {
  caja_error.textContent = err.message;
  caja_error.hidden = false;
}

function ocultarError() {
  caja_error.hidden = true;
  caja_error.textContent = '';
}

// Vista previa mientras se escribe: no se muestra el error hasta pulsar "=".
function actualizar() {
  ocultarError();
  const texto = entrada.value.trim();
  if (!texto) {
    salida.textContent = '0';
    salida.classList.remove('previa');
    dibujarRecta(null);
    return;
  }
  try {
    const r = evaluar(texto);
    salida.textContent = r.toString();
    salida.classList.add('previa');
    dibujarRecta(r);
  } catch {
    salida.classList.add('previa');
  }
}

function calcular() {
  const texto = entrada.value.trim();
  if (!texto) return;
  try {
    const r = evaluar(texto);
    ultimo = r;
    salida.textContent = r.toString();
    salida.classList.remove('previa');
    ocultarError();
    dibujarRecta(r);
    anotarHistorial(texto, r.toString());
  } catch (err) {
    if (!(err instanceof ErrorPleccativo)) throw err;
    mostrarError(err);
    if (Number.isInteger(err.posicion)) {
      entrada.focus();
      entrada.setSelectionRange(err.posicion, Math.min(err.posicion + 1, entrada.value.length));
    }
  }
}

// ---------------------------------------------------------------------------
// Historial

function cargarHistorial() {
  try {
    const datos = JSON.parse(localStorage.getItem(CLAVE_HISTORIAL) || '[]');
    return Array.isArray(datos) ? datos.filter((d) => typeof d?.e === 'string' && typeof d?.r === 'string') : [];
  } catch {
    return [];
  }
}

function guardarHistorial() {
  try {
    localStorage.setItem(CLAVE_HISTORIAL, JSON.stringify(historial));
  } catch {
    // Sin almacenamiento disponible (modo privado): el historial solo dura la visita.
  }
}

function anotarHistorial(expresion, resultado) {
  if (historial[0]?.e === expresion) return;
  historial.unshift({ e: expresion, r: resultado });
  historial = historial.slice(0, MAX_HISTORIAL);
  guardarHistorial();
  pintarHistorial();
}

function pintarHistorial() {
  lista_historial.replaceChildren(
    ...historial.map(({ e, r }) => {
      const li = document.createElement('li');
      const boton = document.createElement('button');
      boton.className = 'fila-historial';
      boton.title = 'Usar esta operación';
      const exp = document.createElement('span');
      exp.className = 'h-exp';
      exp.textContent = e;
      const res = document.createElement('span');
      res.className = 'h-res';
      res.textContent = '= ' + r;
      boton.append(exp, res);
      boton.addEventListener('click', () => {
        entrada.value = e;
        actualizar();
        entrada.focus();
      });
      li.append(boton);
      return li;
    }),
  );
  historial_vacio.hidden = historial.length > 0;
  $('limpiar-historial').hidden = historial.length === 0;
}

// ---------------------------------------------------------------------------
// Recta de tres direcciones (SVG)

const NS = 'http://www.w3.org/2000/svg';
const CX = 160, CY = 150, R = 120;
const ANGULOS = [0, 120, 240];
const CLASES = ['c-pos', 'c-neg', 'c-plec'];

function el(nombre, attrs = {}, texto) {
  const n = document.createElementNS(NS, nombre);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (texto !== undefined) n.textContent = texto;
  return n;
}

function punto(angulo, distancia) {
  const rad = (angulo * Math.PI) / 180;
  return [CX + distancia * Math.cos(rad), CY - distancia * Math.sin(rad)];
}

// Escala "bonita" (5, 10, 20, 50, 100…) que contiene la magnitud.
function escala(m) {
  if (!(m > 5)) return 5;
  const p = 10 ** Math.floor(Math.log10(m));
  for (const f of [1, 2, 5, 10]) if (f * p >= m) return f * p;
  return 10 * p;
}

function dibujarRecta(valor) {
  const max = escala(valor ? valor.magnitud : 0);
  const paso = max / 5;
  const hijos = [];

  ANGULOS.forEach((ang, s) => {
    const [x2, y2] = punto(ang, R + 12);
    hijos.push(el('line', { x1: CX, y1: CY, x2, y2, class: `eje ${CLASES[s]}` }));
    for (let i = 1; i <= 5; i++) {
      const [tx, ty] = punto(ang, (R * i) / 5);
      hijos.push(el('circle', { cx: tx, cy: ty, r: 2.2, class: `marca ${CLASES[s]}` }));
      if (i === 5) {
        // Etiqueta desplazada en perpendicular al eje, a su derecha.
        const perp = ((ang - 90) * Math.PI) / 180;
        hijos.push(el('text', {
          x: tx + 15 * Math.cos(perp),
          y: ty - 15 * Math.sin(perp) + 4,
          class: `etiqueta ${CLASES[s]}`, 'text-anchor': 'middle',
        }, SIMBOLOS[s] + formatearMagnitud(paso * i)));
      }
    }
    const [fx, fy] = punto(ang, R + 26);
    hijos.push(el('text', { x: fx, y: fy + 6, class: `simbolo ${CLASES[s]}`, 'text-anchor': 'middle' },
      SIMBOLOS[s] === '-' ? '−' : SIMBOLOS[s]));
  });
  hijos.push(el('circle', { cx: CX, cy: CY, r: 4, class: 'origen' }));
  hijos.push(el('text', { x: CX - 12, y: CY + 5, class: 'etiqueta', 'text-anchor': 'end' }, '0'));

  if (valor) {
    const dist = Math.min(R, (R * valor.magnitud) / max);
    const [px, py] = punto(ANGULOS[valor.signo], dist);
    const clase = valor.esCero() ? 'neutro' : CLASES[valor.signo];
    hijos.push(el('circle', { cx: px, cy: py, r: 8, class: `punto ${clase}` }));
    const titulo = el('title', {}, valor.esCero() ? 'cero' : `${valor} (${NOMBRES[valor.signo]})`);
    hijos[hijos.length - 1].append(titulo);
    svg.setAttribute('aria-label', `Recta de tres direcciones. Resultado: ${valor.esCero() ? 'cero' : `${valor}, ${NOMBRES[valor.signo]}`}`);
  }
  svg.replaceChildren(...hijos);
}

// ---------------------------------------------------------------------------
// Eventos

$('teclado').addEventListener('click', (ev) => {
  const b = ev.target.closest('button');
  if (!b) return;
  const accion = b.dataset.accion;
  if (b.dataset.texto !== undefined) insertar(b.dataset.texto);
  else if (accion === 'borrar') borrarUno();
  else if (accion === 'borrar-todo') borrarTodo();
  else if (accion === 'igual') calcular();
  else if (accion === 'ans' && ultimo) insertar(`(${ultimo.toString()})`);
  // En móvil no se abre el teclado del sistema (inputmode="none").
  entrada.focus({ preventScroll: true });
});

entrada.addEventListener('input', actualizar);
entrada.addEventListener('keydown', (ev) => {
  if (ev.key === 'Enter' || ev.key === '=') {
    ev.preventDefault();
    calcular();
  } else if (ev.key === 'Escape') {
    borrarTodo();
  }
});

$('ejemplos').addEventListener('click', (ev) => {
  const b = ev.target.closest('button.ejemplo');
  if (!b) return;
  entrada.value = b.textContent;
  calcular();
  document.querySelector('.calculadora').scrollIntoView({ behavior: 'smooth', block: 'start' });
});

$('limpiar-historial').addEventListener('click', () => {
  historial = [];
  guardarHistorial();
  pintarHistorial();
});

// En escritorio se puede escribir directamente; en pantallas táctiles se usa el teclado propio.
if (window.matchMedia('(pointer: fine)').matches) entrada.removeAttribute('inputmode');

pintarHistorial();
dibujarRecta(null);
entrada.focus({ preventScroll: true });
