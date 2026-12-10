// Solucionador de ecuaciones plecativas con una incógnita x.
//
// En la aritmética plecativa la suma no es asociativa y cada número tiene dos
// opuestos, así que no se puede «despejar» como en el álgebra normal. En vez
// de eso se busca: para cada signo (+, −, |) se recorren las cantidades de x
// y se miran los puntos donde los dos lados de la ecuación coinciden. Cada
// solución encontrada se intenta escribir como fracción y se comprueba de
// forma exacta; si no es posible, se da aproximada (≈).

import { compilar, ErrorPlecativo, Plecativo, Magnitud, CERO, POSITIVO } from './plecativo.js';

export const MIN = 1e-6;
export const MAX = 1e6;
const SIGNOS = [0, 1, 2];

// Distancia entre dos plecativos sobre la «estrella» de tres semirrectas:
// en la misma semirrecta se restan; en distintas, el camino pasa por el 0.
function distancia(a, b) {
  const va = a.magnitud.valor;
  const vb = b.magnitud.valor;
  if (a.signo === b.signo || a.esCero() || b.esCero()) return Math.abs(va - vb);
  return va + vb;
}

function crearX(m, signo) {
  return new Plecativo(Magnitud.decimal(m), signo);
}

// Puntos de búsqueda: escala logarítmica fina más enteros y mitades pequeños.
function rejilla() {
  const puntos = new Set();
  const N = 2400;
  const a = Math.log(MIN);
  const b = Math.log(MAX);
  for (let i = 0; i <= N; i++) puntos.add(Math.exp(a + ((b - a) * i) / N));
  for (let i = 1; i <= 200; i++) { puntos.add(i); puntos.add(i - 0.5); }
  return [...puntos].sort((x, y) => x - y);
}
const REJILLA = rejilla();

// Fracciones cercanas a v (fracciones continuas), de más simple a más compleja.
function fraccionesCercanas(v, maxDen = 10000) {
  const res = [];
  let [h0, h1, k0, k1] = [0, 1, 1, 0];
  let x = v;
  for (let i = 0; i < 20; i++) {
    const a = Math.floor(x);
    [h0, h1] = [h1, a * h1 + h0];
    [k0, k1] = [k1, a * k1 + k0];
    if (k1 > maxDen) break;
    res.push([h1, k1]);
    const resto = x - a;
    if (resto < 1e-12) break;
    x = 1 / resto;
  }
  return res;
}

// Divide el texto de la ecuación por su único "=".
export function separar(texto) {
  const partes = texto.split('=');
  if (partes.length === 1) throw new ErrorPlecativo('Falta el signo = de la ecuación.');
  if (partes.length > 2) throw new ErrorPlecativo('Solo puede haber un signo =.');
  if (!/x/i.test(texto)) throw new ErrorPlecativo('La ecuación no tiene ninguna x.');
  if (!partes[0].trim()) throw new ErrorPlecativo('Falta el lado izquierdo del =.');
  if (!partes[1].trim()) throw new ErrorPlecativo('Falta el lado derecho del =.');
  return partes;
}

export function resolverTexto(texto) {
  const [izq, der] = separar(texto);
  return resolver(izq, der);
}

// Devuelve { soluciones: [{ x, exacta, valor }], intervalos: [{ signo, desde, hasta }], todos }
export function resolver(textoIzq, textoDer) {
  const f = compilar(textoIzq);
  const g = compilar(textoDer);
  const lados = (x) => {
    try {
      return [f({ x }), g({ x })];
    } catch (e) {
      if (e instanceof ErrorPlecativo) return null;
      throw e;
    }
  };
  const D = (m, s) => {
    const l = lados(crearX(m, s));
    return l ? distancia(l[0], l[1]) : Infinity;
  };
  // Tolerancia relativa al tamaño de los valores en juego.
  const tolerancia = (m, s) => {
    const l = lados(crearX(m, s));
    const escala = l ? Math.max(1, l[0].magnitud.valor, l[1].magnitud.valor, m) : 1;
    return 1e-9 * escala;
  };

  const soluciones = [];
  const intervalos = [];
  const anadir = (sol) => {
    const ya = soluciones.some((o) => o.x.signo === sol.x.signo
      && Math.abs(o.x.magnitud.valor - sol.x.magnitud.valor) <= 1e-9 * Math.max(1, sol.x.magnitud.valor));
    if (!ya) soluciones.push(sol);
  };

  // x = 0
  const l0 = lados(CERO);
  if (l0 && l0[0].igual(l0[1])) anadir({ x: CERO, exacta: l0[0].exacto && l0[1].exacto, valor: l0[0] });

  for (const s of SIGNOS) {
    const d = REJILLA.map((m) => D(m, s));
    const esCeroEn = (i) => d[i] <= tolerancia(REJILLA[i], s);

    // Tramos enteros de soluciones (por ejemplo, x − x = 0).
    const enTramo = new Array(d.length).fill(false);
    for (let i = 0; i < d.length;) {
      if (!esCeroEn(i)) { i++; continue; }
      let j = i;
      while (j + 1 < d.length && esCeroEn(j + 1)) j++;
      if (j - i >= 3) {
        intervalos.push({ signo: s, desde: REJILLA[i], hasta: REJILLA[j] });
        for (let t = i; t <= j; t++) enTramo[t] = true;
      }
      i = j + 1;
    }

    // Mínimos locales de la distancia: posibles soluciones.
    for (let i = 0; i < d.length; i++) {
      if (enTramo[i] || !Number.isFinite(d[i])) continue;
      const ant = i > 0 ? d[i - 1] : Infinity;
      const sig = i < d.length - 1 ? d[i + 1] : Infinity;
      if (!(d[i] <= ant && d[i] <= sig)) continue;
      if (d[i] === ant && i > 0 && !enTramo[i - 1] && d[i - 1] <= (i > 1 ? d[i - 2] : Infinity)) continue; // meseta: ya contada
      let a = REJILLA[Math.max(0, i - 1)];
      let b = REJILLA[Math.min(d.length - 1, i + 1)];
      // Sección áurea
      const r = (Math.sqrt(5) - 1) / 2;
      let c = b - r * (b - a);
      let e = a + r * (b - a);
      let fc = D(c, s);
      let fe = D(e, s);
      for (let it = 0; it < 120 && b - a > 1e-15 * Math.max(1, b); it++) {
        if (fc <= fe) { b = e; e = c; fe = fc; c = b - r * (b - a); fc = D(c, s); }
        else { a = c; c = e; fc = fe; e = a + r * (b - a); fe = D(e, s); }
      }
      let m = (a + b) / 2;
      if (d[i] < D(m, s)) m = REJILLA[i];
      if (D(m, s) > tolerancia(m, s) * 1e3) continue;
      const exacta = solucionExacta(m, s, lados);
      if (exacta) anadir(exacta);
      else if (D(m, s) <= tolerancia(m, s)) {
        const l = lados(crearX(m, s));
        anadir({ x: crearX(m, s), exacta: false, valor: l[0] });
      }
    }
  }

  soluciones.sort((p, q) => p.x.signo - q.x.signo || p.x.magnitud.valor - q.x.magnitud.valor);
  const todos = intervalos.length === 3 && intervalos.every((t) => t.desde <= MIN * 1.01 && t.hasta >= MAX * 0.99) && !!l0 && l0[0].igual(l0[1]);
  return { soluciones, intervalos, todos };
}

// Prueba si una fracción sencilla cercana a m es solución exacta.
function solucionExacta(m, s, lados) {
  for (const [p, q] of fraccionesCercanas(m)) {
    if (p <= 0) continue;
    if (Math.abs(p / q - m) > 1e-6 * Math.max(1, m)) continue;
    const x = new Plecativo(Magnitud.fraccion(BigInt(p), BigInt(q)), s);
    const l = lados(x);
    if (l && l[0].exacto && l[1].exacto && l[0].igual(l[1])) return { x, exacta: true, valor: l[0] };
  }
  return null;
}

export { POSITIVO };
