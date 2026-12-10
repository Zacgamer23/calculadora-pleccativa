// Números pleccativos: el "tercer tipo de número" del meme de X/Twitter (nov. 2026).
//
// Las reglas siguen la implementación de referencia de la comunidad,
// la librería de Python "pleccative" de Dave Pearson (licencia MIT):
// https://github.com/davep/pleccative
//
// Un número pleccativo tiene una magnitud (>= 0) y uno de tres signos,
// separados 120° entre sí alrededor del cero:
//   +  positivo   (0°)
//   -  negativo   (120°)
//   |  pleccativo (240°)

export const POSITIVO = 0;
export const NEGATIVO = 1;
export const PLECCATIVO = 2;

export const SIMBOLOS = ['+', '-', '|'];
export const NOMBRES = ['positivo', 'negativo', 'pleccativo'];

export class ErrorPleccativo extends Error {
  constructor(mensaje, posicion = null) {
    super(mensaje);
    this.name = 'ErrorPleccativo';
    this.posicion = posicion;
  }
}

const mod3 = (n) => ((n % 3) + 3) % 3;

export class Pleccativo {
  constructor(magnitud = 0, signo = POSITIVO) {
    if (typeof magnitud !== 'number' || Number.isNaN(magnitud) || magnitud < 0) {
      throw new ErrorPleccativo('La magnitud debe ser un número mayor o igual que 0.');
    }
    if (!Number.isFinite(magnitud)) {
      throw new ErrorPleccativo('El resultado es demasiado grande.');
    }
    if (![POSITIVO, NEGATIVO, PLECCATIVO].includes(signo)) {
      throw new ErrorPleccativo('Signo desconocido.');
    }
    this.magnitud = magnitud;
    // El cero no tiene signo: siempre se guarda como positivo.
    this.signo = magnitud === 0 ? POSITIVO : signo;
    Object.freeze(this);
  }

  // Convierte un número real normal (5, -5, 0) en pleccativo.
  static desdeReal(x) {
    return new Pleccativo(Math.abs(x), x < 0 ? NEGATIVO : POSITIVO);
  }

  esCero() {
    return this.magnitud === 0;
  }

  igual(otro) {
    return this.magnitud === otro.magnitud && this.signo === otro.signo;
  }

  // Gira el signo n pasos de 120°.
  rotar(pasos) {
    if (this.esCero()) return CERO;
    return new Pleccativo(this.magnitud, mod3(this.signo + pasos));
  }

  // -x: multiplicar por -1 (gira 120°): + → - → | → +
  negar() {
    return this.rotar(1);
  }

  // ~x: multiplicar por |1 (gira 240°): + → | → - → +
  pleccar() {
    return this.rotar(2);
  }

  // Suma por cancelación:
  //  - mismo signo: se suman las magnitudes;
  //  - distinto signo e igual magnitud: se anulan (0);
  //  - distinto signo: gana el mayor y se reduce en el menor.
  sumar(otro) {
    if (this.esCero()) return otro;
    if (otro.esCero()) return this;
    if (this.signo === otro.signo) {
      return new Pleccativo(this.magnitud + otro.magnitud, this.signo);
    }
    if (this.magnitud === otro.magnitud) return CERO;
    if (this.magnitud > otro.magnitud) {
      return new Pleccativo(this.magnitud - otro.magnitud, this.signo);
    }
    return new Pleccativo(otro.magnitud - this.magnitud, otro.signo);
  }

  // a - b = a + (-b)
  restar(otro) {
    return this.sumar(otro.negar());
  }

  // a | b = a + (~b)   ("pleccación" binaria)
  pleccacion(otro) {
    return this.sumar(otro.pleccar());
  }

  // Se multiplican las magnitudes y los signos se suman módulo 3.
  multiplicar(otro) {
    if (this.esCero() || otro.esCero()) return CERO;
    return new Pleccativo(this.magnitud * otro.magnitud, mod3(this.signo + otro.signo));
  }

  // Se dividen las magnitudes y los signos se restan módulo 3.
  dividir(otro) {
    if (otro.esCero()) throw new ErrorPleccativo('No se puede dividir entre 0.');
    if (this.esCero()) return CERO;
    return new Pleccativo(this.magnitud / otro.magnitud, mod3(this.signo - otro.signo));
  }

  // Potencia con exponente entero (positivo, cero o negativo).
  potencia(n) {
    if (!Number.isInteger(n)) {
      throw new ErrorPleccativo('El exponente debe ser un número entero.');
    }
    if (n === 0) return UNO;
    if (this.esCero()) {
      if (n < 0) throw new ErrorPleccativo('0 no se puede elevar a una potencia negativa.');
      return CERO;
    }
    return new Pleccativo(this.magnitud ** n, mod3(this.signo * n));
  }

  toString() {
    return this.esCero() ? '0' : SIMBOLOS[this.signo] + formatearMagnitud(this.magnitud);
  }
}

export const CERO = new Pleccativo(0, POSITIVO);
export const UNO = new Pleccativo(1, POSITIVO);

// Muestra la magnitud con un máximo de 12 cifras significativas para evitar
// ruidos de coma flotante como 0.30000000000000004.
export function formatearMagnitud(m) {
  if (Number.isInteger(m) && m < 1e21) return String(m);
  const redondeado = Number(m.toPrecision(12));
  return String(redondeado);
}

// ---------------------------------------------------------------------------
// Evaluador de expresiones.
//
// Gramática (de menor a mayor precedencia):
//   expresion := termino (('+' | '-' | '|') termino)*     de izquierda a derecha
//   termino   := factor (('×' | '÷') factor)*              de izquierda a derecha
//   factor    := unario ('^' entero)?
//   unario    := ('+' | '-' | '|' | '~') unario | primario
//   primario  := numero | '(' expresion ')'
//
// Un signo pegado delante de un número forma parte de él: "-2^2" es (-2)^2 = |4,
// igual que en la librería de referencia: Pleccative(-2) ** 2 == |4.
// La suma pleccativa NO es asociativa, así que el orden importa:
// se evalúa siempre de izquierda a derecha.

const ALIAS = {
  '*': '×', 'x': '×', 'X': '×', '·': '×',
  '/': '÷', ':': '÷',
  '−': '-', '–': '-',
  '∣': '|', '¦': '|',
  '**': '^',
};

export function tokenizar(texto) {
  const tokens = [];
  let i = 0;
  while (i < texto.length) {
    const c = texto[i];
    if (/\s/.test(c)) { i++; continue; }
    if (/[0-9.,]/.test(c)) {
      const inicio = i;
      while (i < texto.length && /[0-9.,]/.test(texto[i])) i++;
      const crudo = texto.slice(inicio, i).replace(',', '.');
      if (!/^(\d+\.?\d*|\.\d+)$/.test(crudo)) {
        throw new ErrorPleccativo(`Número no válido: "${texto.slice(inicio, i)}"`, inicio);
      }
      tokens.push({ tipo: 'numero', valor: Number(crudo), texto: crudo, pos: inicio });
      continue;
    }
    if (texto.startsWith('**', i)) {
      tokens.push({ tipo: 'op', valor: '^', pos: i });
      i += 2;
      continue;
    }
    const op = ALIAS[c] ?? c;
    if ('+-|~×÷^()'.includes(op)) {
      tokens.push({ tipo: 'op', valor: op, pos: i });
      i++;
      continue;
    }
    throw new ErrorPleccativo(`Carácter no válido: "${c}"`, i);
  }
  return tokens;
}

export function evaluar(texto) {
  const tokens = tokenizar(texto);
  if (tokens.length === 0) throw new ErrorPleccativo('Escribe una operación.');
  let k = 0;

  const ver = () => tokens[k];
  const esOp = (t, ...ops) => t && t.tipo === 'op' && ops.includes(t.valor);
  const fin = () => (tokens.length ? tokens[tokens.length - 1].pos + 1 : 0);

  function expresion() {
    let izq = termino();
    while (esOp(ver(), '+', '-', '|')) {
      const op = tokens[k++].valor;
      const der = termino();
      if (op === '+') izq = izq.sumar(der);
      else if (op === '-') izq = izq.restar(der);
      else izq = izq.pleccacion(der);
    }
    return izq;
  }

  function termino() {
    let izq = factor();
    while (esOp(ver(), '×', '÷')) {
      const op = tokens[k++].valor;
      const der = factor();
      izq = op === '×' ? izq.multiplicar(der) : izq.dividir(der);
    }
    return izq;
  }

  function factor() {
    const base = unario();
    if (esOp(ver(), '^')) {
      k++;
      const n = exponente();
      if (esOp(ver(), '^')) {
        throw new ErrorPleccativo('Usa paréntesis para encadenar potencias.', ver().pos);
      }
      return base.potencia(n);
    }
    return base;
  }

  // El exponente es un entero normal, opcionalmente con + o - (o entre paréntesis).
  function exponente() {
    let parentesis = false;
    if (esOp(ver(), '(')) { parentesis = true; k++; }
    let signo = 1;
    if (esOp(ver(), '+', '-')) { signo = tokens[k++].valor === '-' ? -1 : 1; }
    const t = ver();
    if (!t || t.tipo !== 'numero' || !Number.isInteger(t.valor)) {
      throw new ErrorPleccativo('El exponente debe ser un número entero.', t ? t.pos : fin());
    }
    k++;
    if (parentesis) {
      if (!esOp(ver(), ')')) throw new ErrorPleccativo('Falta cerrar un paréntesis.', ver() ? ver().pos : fin());
      k++;
    }
    return signo * t.valor;
  }

  function unario() {
    const t = ver();
    if (esOp(t, '+', '-', '|', '~')) {
      k++;
      const sig = ver();
      // Signo pegado a un número: forma parte del número (-2, |3, +5).
      if (sig && sig.tipo === 'numero' && t.valor !== '~') {
        k++;
        const n = new Pleccativo(sig.valor, POSITIVO);
        if (t.valor === '-') return n.negar();
        if (t.valor === '|') return n.pleccar();
        return n;
      }
      const v = unario();
      if (t.valor === '-') return v.negar();
      if (t.valor === '|' || t.valor === '~') return v.pleccar();
      return v;
    }
    return primario();
  }

  function primario() {
    const t = ver();
    if (!t) throw new ErrorPleccativo('La operación está incompleta.', fin());
    if (t.tipo === 'numero') {
      k++;
      return new Pleccativo(t.valor, POSITIVO);
    }
    if (esOp(t, '(')) {
      k++;
      const v = expresion();
      if (!esOp(ver(), ')')) {
        throw new ErrorPleccativo('Falta cerrar un paréntesis.', ver() ? ver().pos : fin());
      }
      k++;
      return v;
    }
    throw new ErrorPleccativo(`No esperaba "${t.valor}" aquí.`, t.pos);
  }

  const resultado = expresion();
  if (k < tokens.length) {
    const t = tokens[k];
    throw new ErrorPleccativo(`No esperaba "${t.valor ?? t.texto}" aquí.`, t.pos);
  }
  return resultado;
}
