// Números plecativos: el "tercer tipo de número" del meme de X/Twitter (nov. 2026),
// conocido en inglés como "pleccative numbers".
//
// Las reglas de signos siguen la implementación de referencia de la comunidad,
// la librería de Python "pleccative" de Dave Pearson (licencia MIT):
// https://github.com/davep/pleccative
//
// Un número plecativo tiene una magnitud (>= 0) y uno de tres signos,
// separados 120° entre sí alrededor del cero:
//   +  positivo   (0°)
//   -  negativo   (120°)
//   |  plecativo  (240°)
//
// Las magnitudes son fracciones exactas (BigInt) siempre que se puede; las
// raíces no exactas y π pasan a ser decimales aproximados.

export const POSITIVO = 0;
export const NEGATIVO = 1;
export const PLECATIVO = 2;

export const SIMBOLOS = ['+', '-', '|'];
export const NOMBRES = ['positivo', 'negativo', 'plecativo'];

export class ErrorPlecativo extends Error {
  constructor(mensaje) {
    super(mensaje);
    this.name = 'ErrorPlecativo';
  }
}

const mod3 = (n) => ((n % 3) + 3) % 3;
const MAX_DIGITOS = 300; // por encima, la fracción exacta pasa a decimal
const TOLERANCIA = 1e-12; // para comparar decimales aproximados

// ---------------------------------------------------------------------------
// Utilidades con BigInt

const abs = (a) => (a < 0n ? -a : a);
function mcd(a, b) {
  a = abs(a); b = abs(b);
  while (b) [a, b] = [b, a % b];
  return a;
}
const digitos = (a) => abs(a).toString().length;

// Convierte n/d a número decimal sin desbordar con BigInt enormes.
function aDecimal(n, d) {
  const sn = n.toString(), sd = d.toString();
  const cn = Math.min(17, sn.length), cd = Math.min(17, sd.length);
  const mn = Number(sn.slice(0, cn)), md = Number(sd.slice(0, cd));
  const exp = (sn.length - cn) - (sd.length - cd);
  return (mn / md) * 10 ** exp;
}

// Raíz k-ésima entera exacta de a (a >= 0), o null si no es exacta.
function raizEntera(a, k) {
  if (a < 2n) return a;
  // Aproximación inicial con decimales y ajuste fino.
  const estimacion = Math.exp(Math.log(aDecimal(a, 1n)) / k);
  if (!Number.isFinite(estimacion)) return null;
  const K = BigInt(k);
  // Se empieza un poco por encima de la raíz y Newton baja hasta ella.
  let x = BigInt(Math.ceil(estimacion * (1 + 1e-9))) + 1n;
  while (x ** K > a) {
    const siguiente = ((K - 1n) * x + a / x ** (K - 1n)) / K;
    if (siguiente >= x) { x -= 1n; continue; }
    x = siguiente;
  }
  while ((x + 1n) ** K <= a) x += 1n;
  return x ** K === a ? x : null;
}

// ---------------------------------------------------------------------------
// Magnitud: fracción exacta n/d (n >= 0, d > 0) o decimal aproximado.

export class Magnitud {
  constructor(exacta, n, d, v) {
    this.exacta = exacta;
    this.n = n;
    this.d = d;
    this.v = v;
    Object.freeze(this);
  }

  static fraccion(n, d = 1n) {
    if (d === 0n) throw new ErrorPlecativo('No se puede dividir entre 0.');
    if (n < 0n || d < 0n) throw new ErrorPlecativo('La magnitud no puede ser negativa.');
    const g = mcd(n, d) || 1n;
    n /= g; d /= g;
    if (digitos(n) > MAX_DIGITOS || digitos(d) > MAX_DIGITOS) return Magnitud.decimal(aDecimal(n, d));
    return new Magnitud(true, n, d, null);
  }

  static decimal(v) {
    if (Number.isNaN(v) || v < 0) throw new ErrorPlecativo('Resultado no válido.');
    if (!Number.isFinite(v)) throw new ErrorPlecativo('El resultado es demasiado grande.');
    return new Magnitud(false, null, null, v);
  }

  // "12.5" -> 25/2 (exacto). Admite notación científica "1.5e-3".
  static desdeTexto(texto) {
    const m = /^(\d*)(?:\.(\d*))?(?:e([+-]?\d+))?$/i.exec(texto);
    if (!m || (m[1] === '' && (m[2] ?? '') === '')) throw new ErrorPlecativo(`Número no válido: "${texto}"`);
    const decimales = m[2] ?? '';
    let n = BigInt((m[1] || '0') + decimales);
    let d = 10n ** BigInt(decimales.length);
    const e = Number(m[3] ?? 0);
    if (Math.abs(e) > MAX_DIGITOS) return Magnitud.decimal(Number(texto));
    if (e > 0) n *= 10n ** BigInt(e);
    else if (e < 0) d *= 10n ** BigInt(-e);
    return Magnitud.fraccion(n, d);
  }

  get valor() {
    return this.exacta ? aDecimal(this.n, this.d) : this.v;
  }

  esCero() {
    return this.exacta ? this.n === 0n : this.v === 0;
  }

  esEntera() {
    return this.exacta && this.d === 1n;
  }

  // -1, 0 o 1. Con decimales aproximados, lo casi igual cuenta como igual.
  comparar(o) {
    if (this.exacta && o.exacta) {
      const a = this.n * o.d, b = o.n * this.d;
      return a === b ? 0 : a < b ? -1 : 1;
    }
    const a = this.valor, b = o.valor;
    if (Math.abs(a - b) <= TOLERANCIA * Math.max(a, b)) return 0;
    return a < b ? -1 : 1;
  }

  sumar(o) {
    if (this.exacta && o.exacta) return Magnitud.fraccion(this.n * o.d + o.n * this.d, this.d * o.d);
    return Magnitud.decimal(this.valor + o.valor);
  }

  // |a - b| (quien llama ya sabe cuál es mayor)
  diferencia(o) {
    if (this.exacta && o.exacta) return Magnitud.fraccion(abs(this.n * o.d - o.n * this.d), this.d * o.d);
    return Magnitud.decimal(Math.abs(this.valor - o.valor));
  }

  multiplicar(o) {
    if (this.exacta && o.exacta) return Magnitud.fraccion(this.n * o.n, this.d * o.d);
    return Magnitud.decimal(this.valor * o.valor);
  }

  dividir(o) {
    if (o.esCero()) throw new ErrorPlecativo('No se puede dividir entre 0.');
    if (this.exacta && o.exacta) return Magnitud.fraccion(this.n * o.d, this.d * o.n);
    return Magnitud.decimal(this.valor / o.valor);
  }

  potenciaEntera(k) {
    if (k === 0) return UNO_M;
    if (this.esCero()) {
      if (k < 0) throw new ErrorPlecativo('0 no se puede elevar a una potencia negativa.');
      return this;
    }
    let base = this;
    if (k < 0) { base = UNO_M.dividir(this); k = -k; }
    if (base.exacta) {
      const cifras = k * Math.max(digitos(base.n), digitos(base.d));
      if (cifras <= MAX_DIGITOS * 2) return Magnitud.fraccion(base.n ** BigInt(k), base.d ** BigInt(k));
    }
    const v = base.valor ** k;
    if (v === 0) throw new ErrorPlecativo('El resultado es demasiado pequeño.');
    return Magnitud.decimal(v);
  }

  // Raíz k-ésima de la magnitud (k entero >= 1). Exacta si se puede.
  raiz(k) {
    if (k === 1 || this.esCero()) return this;
    if (this.exacta) {
      const rn = raizEntera(this.n, k), rd = raizEntera(this.d, k);
      if (rn !== null && rd !== null) return Magnitud.fraccion(rn, rd);
    }
    return Magnitud.decimal(this.valor ** (1 / k));
  }
}

const UNO_M = new Magnitud(true, 1n, 1n, null);
const CERO_M = new Magnitud(true, 0n, 1n, null);

// ---------------------------------------------------------------------------
// Número plecativo

export class Plecativo {
  constructor(magnitud = CERO_M, signo = POSITIVO) {
    if (!(magnitud instanceof Magnitud)) magnitud = numeroAMagnitud(magnitud);
    if (![POSITIVO, NEGATIVO, PLECATIVO].includes(signo)) throw new ErrorPlecativo('Signo desconocido.');
    this.magnitud = magnitud;
    // El cero no tiene signo: siempre se guarda como positivo.
    this.signo = magnitud.esCero() ? POSITIVO : signo;
    Object.freeze(this);
  }

  static desdeTexto(texto, signo = POSITIVO) {
    return new Plecativo(Magnitud.desdeTexto(texto), signo);
  }

  get exacto() {
    return this.magnitud.exacta;
  }

  esCero() {
    return this.magnitud.esCero();
  }

  igual(otro) {
    return this.signo === otro.signo && this.magnitud.comparar(otro.magnitud) === 0;
  }

  // Gira el signo n pasos de 120°.
  rotar(pasos) {
    if (this.esCero()) return CERO;
    return new Plecativo(this.magnitud, mod3(this.signo + pasos));
  }

  // -x: multiplicar por -1 (gira 120°): + → - → | → +
  negar() {
    return this.rotar(1);
  }

  // |x: multiplicar por |1 (gira 240°): + → | → - → +
  plecar() {
    return this.rotar(2);
  }

  // Suma por cancelación:
  //  - mismo signo: se suman las magnitudes;
  //  - distinto signo e igual magnitud: se anulan (0);
  //  - distinto signo: gana el mayor y se reduce en el menor.
  sumar(otro) {
    if (this.esCero()) return otro;
    if (otro.esCero()) return this;
    if (this.signo === otro.signo) return new Plecativo(this.magnitud.sumar(otro.magnitud), this.signo);
    const c = this.magnitud.comparar(otro.magnitud);
    if (c === 0) return CERO;
    if (c > 0) return new Plecativo(this.magnitud.diferencia(otro.magnitud), this.signo);
    return new Plecativo(otro.magnitud.diferencia(this.magnitud), otro.signo);
  }

  // a - b = a + (-b)
  restar(otro) {
    return this.sumar(otro.negar());
  }

  // a | b = a + (|b)   ("plecación" binaria)
  plecacion(otro) {
    return this.sumar(otro.plecar());
  }

  // Se multiplican las magnitudes y los signos se suman módulo 3.
  multiplicar(otro) {
    if (this.esCero() || otro.esCero()) return CERO;
    return new Plecativo(this.magnitud.multiplicar(otro.magnitud), mod3(this.signo + otro.signo));
  }

  // Se dividen las magnitudes y los signos se restan módulo 3.
  dividir(otro) {
    if (otro.esCero()) throw new ErrorPlecativo('No se puede dividir entre 0.');
    if (this.esCero()) return CERO;
    return new Plecativo(this.magnitud.dividir(otro.magnitud), mod3(this.signo - otro.signo));
  }

  // Potencia con exponente entero: el signo gira (signo × k) pasos.
  potenciaEntera(k) {
    if (!Number.isSafeInteger(k)) throw new ErrorPlecativo('Exponente demasiado grande.');
    if (k === 0) return UNO;
    return new Plecativo(this.magnitud.potenciaEntera(k), mod3(this.signo * k));
  }

  // Raíz k-ésima principal (k entero >= 1).
  // Elevar a k gira el signo (signo × k) pasos, así que:
  //  - si k no es múltiplo de 3, cada número tiene exactamente una raíz;
  //  - si k es múltiplo de 3, x^k siempre es positivo: los positivos tienen
  //    tres raíces (+r, -r y |r; se devuelve +r) y los demás ninguna.
  raiz(k) {
    if (!Number.isSafeInteger(k) || k < 1) {
      throw new ErrorPlecativo('El índice de la raíz debe ser un número entero mayor que 0.');
    }
    if (this.esCero()) return CERO;
    if (k % 3 === 0) {
      if (this.signo !== POSITIVO) {
        throw new ErrorPlecativo(`Ningún número elevado a ${k} da ${NOMBRES[this.signo]}: esa raíz no existe.`);
      }
      return new Plecativo(this.magnitud.raiz(k), POSITIVO);
    }
    const inverso = k % 3 === 1 ? 1 : 2; // inverso de k módulo 3
    return new Plecativo(this.magnitud.raiz(k), mod3(this.signo * inverso));
  }

  // Todas las raíces k-ésimas (para mostrar las otras soluciones).
  raices(k) {
    const principal = this.raiz(k);
    if (k % 3 === 0 && !principal.esCero()) return [principal, principal.negar(), principal.plecar()];
    return [principal];
  }

  // Potencia con exponente fraccionario p/q: x^(p/q) = (raíz q de x)^p.
  potencia(exponente) {
    if (exponente.signo === PLECATIVO && !exponente.esCero()) {
      throw new ErrorPlecativo('El exponente no puede ser plecativo: tiene que ser un número normal.');
    }
    const m = exponente.magnitud;
    const negativo = exponente.signo === NEGATIVO;
    if (m.exacta) {
      if (m.d > 1_000_000n || m.n > 10n ** 15n) throw new ErrorPlecativo('Exponente demasiado grande.');
      const p = Number(m.n) * (negativo ? -1 : 1);
      const q = Number(m.d);
      if (this.esCero()) {
        if (p < 0) throw new ErrorPlecativo('0 no se puede elevar a una potencia negativa.');
        return p === 0 ? UNO : CERO;
      }
      return q === 1 ? this.potenciaEntera(p) : this.raiz(q).potenciaEntera(p);
    }
    // Exponente decimal no exacto (por ejemplo, con π): solo vale para positivos.
    const r = (negativo ? -1 : 1) * m.valor;
    if (this.esCero()) {
      if (r < 0) throw new ErrorPlecativo('0 no se puede elevar a una potencia negativa.');
      return CERO;
    }
    if (this.signo !== POSITIVO) {
      throw new ErrorPlecativo('Un número negativo o plecativo solo se puede elevar a exponentes exactos (enteros o fracciones).');
    }
    const v = this.magnitud.valor ** r;
    if (v === 0) throw new ErrorPlecativo('El resultado es demasiado pequeño.');
    return new Plecativo(Magnitud.decimal(v), POSITIVO);
  }

  // Texto que se puede volver a evaluar: "|3/2", "-0.5", "0".
  toString() {
    if (this.esCero()) return '0';
    const m = this.magnitud;
    const cuerpo = m.exacta ? (m.d === 1n ? m.n.toString() : `${m.n}/${m.d}`) : formatearDecimal(m);
    return SIMBOLOS[this.signo] + cuerpo;
  }

  // Texto para usar dentro de una expresión (la barra de fracción como ÷).
  aExpresion() {
    if (this.esCero()) return '0';
    const m = this.magnitud;
    if (m.exacta) return SIMBOLOS[this.signo] + (m.d === 1n ? m.n.toString() : `${m.n}÷${m.d}`);
    return SIMBOLOS[this.signo] + String(m.v);
  }
}

function numeroAMagnitud(x) {
  if (typeof x === 'number') {
    if (Number.isInteger(x) && x >= 0) return Magnitud.fraccion(BigInt(x));
    if (x >= 0) return Magnitud.desdeTexto(String(x));
  }
  if (typeof x === 'bigint' && x >= 0n) return Magnitud.fraccion(x);
  throw new ErrorPlecativo('La magnitud debe ser un número mayor o igual que 0.');
}

export const CERO = new Plecativo(CERO_M, POSITIVO);
export const UNO = new Plecativo(UNO_M, POSITIVO);
export const PI = new Plecativo(Magnitud.decimal(Math.PI), POSITIVO);

// ---------------------------------------------------------------------------
// Formato decimal: 12 cifras significativas como máximo.
// Devuelve { mantisa, exponente } si hace falta notación científica.

export function partesDecimales(m, cifras = 12) {
  let texto;
  if (m.exacta) {
    if (m.n === 0n) return { mantisa: '0', exponente: 0 };
    // Exponente decimal aproximado y redondeo exacto a "cifras" cifras.
    let e = m.n.toString().length - m.d.toString().length;
    if (m.n * 10n ** BigInt(Math.max(0, -e)) < m.d * 10n ** BigInt(Math.max(0, e))) e -= 1;
    const escala = cifras - 1 - e;
    let num = m.n * (escala >= 0 ? 10n ** BigInt(escala) : 1n);
    let den = m.d * (escala < 0 ? 10n ** BigInt(-escala) : 1n);
    let q = num / den;
    if ((num % den) * 2n >= den) q += 1n;
    if (q.toString().length > cifras) { q /= 10n; e += 1; }
    const dig = q.toString();
    texto = `${dig[0]}.${dig.slice(1)}e${e}`;
  } else {
    texto = m.v.toExponential(cifras - 1);
  }
  const [mant, expTxt] = texto.split('e');
  const exponente = Number(expTxt);
  const [ent, dec = ''] = mant.split('.');
  const digs = (ent + dec).replace(/0+$/, '') || '0';
  if (exponente >= -6 && exponente < 15) {
    // Notación normal
    let s;
    if (exponente >= 0) {
      const enteros = digs.slice(0, exponente + 1).padEnd(exponente + 1, '0');
      const resto = digs.slice(exponente + 1);
      s = resto ? `${enteros}.${resto}` : enteros;
    } else {
      s = `0.${'0'.repeat(-exponente - 1)}${digs}`;
    }
    return { mantisa: s, exponente: 0 };
  }
  return { mantisa: digs.length > 1 ? `${digs[0]}.${digs.slice(1)}` : digs, exponente };
}

export function formatearDecimal(m) {
  const { mantisa, exponente } = partesDecimales(m);
  return exponente ? `${mantisa}e${exponente}` : mantisa;
}

// ---------------------------------------------------------------------------
// Evaluador de expresiones.
//
// Gramática (de menor a mayor precedencia):
//   expresion := termino (('+' | '-' | '|') termino)*         de izquierda a derecha
//   termino   := factor (('×' | '÷') factor | factor_implicito)*
//   factor    := unario ('^' factor)?                         potencia (de derecha a izquierda)
//   unario    := ('+' | '-' | '|') unario | primario
//   primario  := numero | '(' expresion ')' | 'π' | 'ans'
//              | '√' '(' expresion ')' | 'raiz' '(' expresion ';' expresion ')'
//
// Un signo pegado delante de un número forma parte de él: "-2^2" es (-2)^2 = |4,
// igual que en la librería de referencia: Pleccative(-2) ** 2 == |4.
// La suma plecativa NO es asociativa, así que el orden importa: se evalúa
// siempre de izquierda a derecha. "2π" o "2(3)" multiplican sin poner ×.

const ALIAS = {
  '*': '×', '·': '×', '/': '÷', ':': '÷',
  '−': '-', '–': '-', '∣': '|', '¦': '|',
};

export function tokenizar(texto) {
  const tokens = [];
  let i = 0;
  while (i < texto.length) {
    const c = texto[i];
    if (/\s/.test(c)) { i++; continue; }
    if (/[0-9.,]/.test(c)) {
      const m = /^[0-9.,]+(?:[eE][+-]?\d+)?/.exec(texto.slice(i));
      const crudo = m[0];
      const normal = crudo.replace(',', '.');
      if (!/^(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(normal)) {
        throw new ErrorPlecativo(`Número no válido: "${crudo}"`);
      }
      tokens.push({ tipo: 'numero', valor: normal });
      i += crudo.length;
      continue;
    }
    if (c === '□') throw new ErrorPlecativo('Hay un hueco sin rellenar.');
    const palabra = /^(raiz|ans|pi|π|√|x)/i.exec(texto.slice(i));
    if (palabra) {
      const p = palabra[0].toLowerCase();
      tokens.push({ tipo: 'id', valor: p === 'pi' ? 'π' : p });
      i += palabra[0].length;
      continue;
    }
    if (texto.startsWith('**', i)) { tokens.push({ tipo: 'op', valor: '^' }); i += 2; continue; }
    const op = ALIAS[c] ?? c;
    if ('+-|×÷^();'.includes(op)) { tokens.push({ tipo: 'op', valor: op }); i++; continue; }
    throw new ErrorPlecativo(`Carácter no válido: "${c}"`);
  }
  return tokens;
}

export function evaluar(texto, contexto = {}) {
  return compilar(texto)(contexto);
}

// Analiza el texto una sola vez y devuelve una función (contexto) => Plecativo.
// Así el solucionador de ecuaciones puede probar muchos valores de x deprisa.
export function compilar(texto) {
  const tokens = tokenizar(texto);
  if (tokens.length === 0) throw new ErrorPlecativo('Escribe una operación.');
  let k = 0;
  const ver = () => tokens[k];
  const esOp = (t, ...ops) => t && t.tipo === 'op' && ops.includes(t.valor);
  const describe = (t) => (t ? `"${t.valor}"` : 'el final');

  function esperar(op) {
    if (!esOp(ver(), op)) {
      if (op === ')') throw new ErrorPlecativo('Falta cerrar un paréntesis.');
      throw new ErrorPlecativo(`Esperaba "${op}" y encontré ${describe(ver())}.`);
    }
    k++;
  }

  function expresion() {
    let izq = termino();
    while (esOp(ver(), '+', '-', '|')) {
      const op = tokens[k++].valor;
      const der = termino();
      const a = izq;
      if (op === '+') izq = (c) => a(c).sumar(der(c));
      else if (op === '-') izq = (c) => a(c).restar(der(c));
      else izq = (c) => a(c).plecacion(der(c));
    }
    return izq;
  }

  // ¿Empieza aquí un factor que se multiplica sin "×"? (2π, 2x, 2√3, 2(3), (2)(3))
  const empiezaImplicito = (t) => t && ((t.tipo === 'op' && t.valor === '(') || t.tipo === 'id');

  function termino() {
    let izq = factor();
    for (;;) {
      const a = izq;
      if (esOp(ver(), '×', '÷')) {
        const op = tokens[k++].valor;
        const der = factor();
        izq = op === '×' ? (c) => a(c).multiplicar(der(c)) : (c) => a(c).dividir(der(c));
      } else if (empiezaImplicito(ver())) {
        const der = factor();
        izq = (c) => a(c).multiplicar(der(c));
      } else {
        return izq;
      }
    }
  }

  function factor() {
    const base = unario();
    if (esOp(ver(), '^')) {
      k++;
      const exp = factor();
      return (c) => base(c).potencia(exp(c));
    }
    return base;
  }

  function unario() {
    const t = ver();
    if (esOp(t, '+', '-', '|')) {
      k++;
      const sig = ver();
      let v;
      // Signo pegado a un número: forma parte del número (-2, |3, +5).
      if (sig && sig.tipo === 'numero') {
        k++;
        const n = Plecativo.desdeTexto(sig.valor);
        v = () => n;
      } else v = unario();
      if (t.valor === '-') return (c) => v(c).negar();
      if (t.valor === '|') return (c) => v(c).plecar();
      return v;
    }
    return primario();
  }

  function primario() {
    const t = ver();
    if (!t) throw new ErrorPlecativo('La operación está incompleta.');
    if (t.tipo === 'numero') {
      k++;
      const n = Plecativo.desdeTexto(t.valor);
      return () => n;
    }
    if (esOp(t, '(')) {
      k++;
      if (esOp(ver(), ')')) throw new ErrorPlecativo('Hay unos paréntesis vacíos.');
      const v = expresion();
      esperar(')');
      return v;
    }
    if (t.tipo === 'id') {
      k++;
      if (t.valor === 'π') return () => PI;
      if (t.valor === 'x') {
        return (c) => {
          if (!c.x) throw new ErrorPlecativo('La x solo se usa en las ecuaciones.');
          return c.x;
        };
      }
      if (t.valor === 'ans') {
        return (c) => {
          if (!c.ans) throw new ErrorPlecativo('Todavía no hay un resultado anterior.');
          return c.ans;
        };
      }
      if (t.valor === '√') {
        esperar('(');
        const v = expresion();
        esperar(')');
        return (c) => v(c).raiz(2);
      }
      // raiz(indice; radicando)
      esperar('(');
      const indice = expresion();
      esperar(';');
      const radicando = expresion();
      esperar(')');
      return (c) => radicando(c).raiz(indiceEntero(indice(c)));
    }
    throw new ErrorPlecativo(`No esperaba ${describe(t)} aquí.`);
  }

  const raiz = expresion();
  if (k < tokens.length) throw new ErrorPlecativo(`No esperaba ${describe(tokens[k])} aquí.`);
  return (contexto = {}) => raiz(contexto);
}

function indiceEntero(p) {
  if (p.signo !== POSITIVO || !p.magnitud.esEntera() || p.esCero() || p.magnitud.n > 1000n) {
    throw new ErrorPlecativo('El índice de la raíz debe ser un número entero positivo (como mucho 1000).');
  }
  return Number(p.magnitud.n);
}
