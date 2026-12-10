// Editor de expresiones con "pantalla natural": fracciones apiladas,
// exponentes elevados y raíces con su símbolo, como se escriben en papel.
//
// Modelo: una lista de nodos ("hueco"). Cada nodo es
//   { t: 'c', v: '7' }                    carácter (cifra, coma, operador, paréntesis, π)
//   { t: 'ans' }                          resultado anterior
//   { t: 'frac', n: [], d: [] }           fracción
//   { t: 'pot', e: [] }                   exponente del elemento anterior
//   { t: 'raiz', i: [] | null, b: [] }    raíz (i = null: raíz cuadrada)
// El cursor es { hueco, pos }.

const HUECOS = { frac: ['n', 'd'], pot: ['e'], raiz: ['i', 'b'] };
const huecosDe = (nodo) => (HUECOS[nodo.t] ?? []).filter((k) => nodo[k] !== null && nodo[k] !== undefined);
const VISIBLE = { '-': '−', '.': ',', '*': '×', '/': '÷' };

export class Editor {
  constructor() {
    this.limpiar();
  }

  limpiar() {
    this.raiz = [];
    this.cursor = { hueco: this.raiz, pos: 0 };
  }

  estaVacio() {
    return this.raiz.length === 0;
  }

  // ---- Navegación por el árbol ------------------------------------------

  // Devuelve { nodo, clave, padre } del hueco h (o null si es la raíz).
  buscarPadre(h, lista = this.raiz) {
    for (const nodo of lista) {
      for (const clave of huecosDe(nodo)) {
        if (nodo[clave] === h) return { nodo, clave, padre: lista };
        const r = this.buscarPadre(h, nodo[clave]);
        if (r) return r;
      }
    }
    return null;
  }

  izquierda() {
    const { hueco, pos } = this.cursor;
    if (pos > 0) {
      const nodo = hueco[pos - 1];
      const claves = huecosDe(nodo);
      if (claves.length) {
        const h = nodo[claves[claves.length - 1]];
        this.cursor = { hueco: h, pos: h.length };
      } else this.cursor.pos--;
      return;
    }
    const p = this.buscarPadre(hueco);
    if (!p) return;
    const claves = huecosDe(p.nodo);
    const i = claves.indexOf(p.clave);
    if (i > 0) {
      const h = p.nodo[claves[i - 1]];
      this.cursor = { hueco: h, pos: h.length };
    } else this.cursor = { hueco: p.padre, pos: p.padre.indexOf(p.nodo) };
  }

  derecha() {
    const { hueco, pos } = this.cursor;
    if (pos < hueco.length) {
      const nodo = hueco[pos];
      const claves = huecosDe(nodo);
      if (claves.length) this.cursor = { hueco: nodo[claves[0]], pos: 0 };
      else this.cursor.pos++;
      return;
    }
    const p = this.buscarPadre(hueco);
    if (!p) return;
    const claves = huecosDe(p.nodo);
    const i = claves.indexOf(p.clave);
    if (i < claves.length - 1) this.cursor = { hueco: p.nodo[claves[i + 1]], pos: 0 };
    else this.cursor = { hueco: p.padre, pos: p.padre.indexOf(p.nodo) + 1 };
  }

  // Sale de todas las estructuras y pone el cursor al final.
  alFinal() {
    this.cursor = { hueco: this.raiz, pos: this.raiz.length };
  }

  // ---- Edición -------------------------------------------------------------

  insertarNodo(nodo) {
    const { hueco, pos } = this.cursor;
    hueco.splice(pos, 0, nodo);
    this.cursor.pos++;
  }

  caracter(v) {
    this.insertarNodo({ t: 'c', v });
  }

  ans() {
    this.insertarNodo({ t: 'ans' });
  }

  // Fracción: si justo antes hay un número, pasa a ser el numerador.
  fraccion() {
    const { hueco, pos } = this.cursor;
    let inicio = pos;
    while (inicio > 0 && hueco[inicio - 1].t === 'c' && /[0-9.]/.test(hueco[inicio - 1].v)) inicio--;
    const numerador = hueco.splice(inicio, pos - inicio);
    const nodo = { t: 'frac', n: numerador, d: [] };
    hueco.splice(inicio, 0, nodo);
    this.cursor = numerador.length ? { hueco: nodo.d, pos: 0 } : { hueco: nodo.n, pos: 0 };
  }

  // Exponente. Con texto fijo (x², x³) el cursor queda detrás.
  potencia(fijo = null) {
    const nodo = { t: 'pot', e: fijo ? [...fijo].map((v) => ({ t: 'c', v })) : [] };
    this.insertarNodo(nodo);
    if (!fijo) this.cursor = { hueco: nodo.e, pos: 0 };
  }

  // Raíz: indice null = cuadrada; '' = índice a rellenar; '3' = cúbica.
  raizN(indice = null) {
    const nodo = { t: 'raiz', i: indice === null ? null : [...indice].map((v) => ({ t: 'c', v })), b: [] };
    this.insertarNodo(nodo);
    this.cursor = indice === '' ? { hueco: nodo.i, pos: 0 } : { hueco: nodo.b, pos: 0 };
  }

  borrar() {
    const { hueco, pos } = this.cursor;
    if (pos > 0) {
      const nodo = hueco[pos - 1];
      const claves = huecosDe(nodo);
      if (claves.length && claves.some((k) => nodo[k].length)) {
        this.izquierda(); // entra en la estructura para ir borrando su contenido
        return;
      }
      hueco.splice(pos - 1, 1);
      this.cursor.pos--;
      return;
    }
    const p = this.buscarPadre(hueco);
    if (!p) return;
    const claves = huecosDe(p.nodo);
    if (claves.every((k) => p.nodo[k].length === 0)) {
      const i = p.padre.indexOf(p.nodo);
      p.padre.splice(i, 1);
      this.cursor = { hueco: p.padre, pos: i };
      return;
    }
    // Fracción con numerador: al borrar desde el denominador vacío se deshace
    // la fracción y el numerador vuelve a su sitio.
    if (p.nodo.t === 'frac' && p.clave === 'd' && p.nodo.d.length === 0) {
      const i = p.padre.indexOf(p.nodo);
      p.padre.splice(i, 1, ...p.nodo.n);
      this.cursor = { hueco: p.padre, pos: i + p.nodo.n.length };
      return;
    }
    this.izquierda();
  }

  // ---- Conversión ----------------------------------------------------------

  // Texto que entiende el evaluador. Los huecos vacíos se marcan con □.
  aTexto(lista = this.raiz) {
    let s = '';
    for (const nodo of lista) {
      switch (nodo.t) {
        case 'c': s += nodo.v; break;
        case 'ans': s += 'ans'; break;
        case 'frac': s += `((${this.relleno(nodo.n)})÷(${this.relleno(nodo.d)}))`; break;
        case 'pot': s += `^(${this.relleno(nodo.e)})`; break;
        case 'raiz':
          s += nodo.i === null ? `√(${this.relleno(nodo.b)})` : `raiz(${this.relleno(nodo.i)};${this.relleno(nodo.b)})`;
          break;
        default: throw new Error('nodo desconocido');
      }
    }
    return s;
  }

  relleno(lista) {
    return lista.length ? this.aTexto(lista) : '□';
  }

  // Copia serializable (para el historial).
  exportar() {
    return JSON.parse(JSON.stringify(this.raiz));
  }

  importar(lista) {
    this.raiz = validar(lista);
    this.alFinal();
  }

  // Sustituye los nodos "ans" por su valor escrito (para guardar en el historial).
  fijarAns(valorTexto) {
    const reemplazar = (lista) => {
      for (let i = 0; i < lista.length; i++) {
        const nodo = lista[i];
        if (nodo.t === 'ans') {
          const chars = ['(', ...valorTexto, ')'].map((v) => ({ t: 'c', v }));
          lista.splice(i, 1, ...chars);
          i += chars.length - 1;
        } else for (const k of huecosDe(nodo)) reemplazar(nodo[k]);
      }
    };
    const copia = this.exportar();
    reemplazar(copia);
    return copia;
  }

  // ---- Dibujo --------------------------------------------------------------

  // Pinta la expresión en "contenedor". Cada elemento tocable recibe
  // data-ref para poder colocar el cursor con el dedo.
  dibujar(contenedor, { conCursor = true } = {}) {
    this.refs = [];
    contenedor.replaceChildren(this.dibujarLista(this.raiz, conCursor, true));
  }

  dibujarLista(lista, conCursor, esRaiz = false) {
    const caja = document.createElement('span');
    caja.className = esRaiz ? 'ex-fila' : 'ex-hueco';
    const ref = (pos) => {
      this.refs.push({ hueco: lista, pos });
      return String(this.refs.length - 1);
    };
    const cursorAqui = (pos) => conCursor && this.cursor.hueco === lista && this.cursor.pos === pos;
    const ponerCursor = () => {
      const c = document.createElement('span');
      c.className = 'ex-cursor';
      caja.append(c);
    };

    if (lista.length === 0 && !esRaiz) {
      caja.classList.add('vacio');
      caja.dataset.ref = ref(0);
      if (cursorAqui(0)) ponerCursor();
      return caja;
    }

    lista.forEach((nodo, i) => {
      if (cursorAqui(i)) ponerCursor();
      let el;
      if (nodo.t === 'c' || nodo.t === 'ans') {
        el = document.createElement('span');
        const v = nodo.t === 'ans' ? 'Ans' : nodo.v;
        el.textContent = VISIBLE[v] ?? v;
        el.className = 'ex-c' + (nodo.t === 'ans' ? ' ex-ans' : '') + claseSigno(v) + (v === 'x' ? ' ex-var' : v === '=' ? ' ex-igual' : '');
        el.dataset.ref = ref(i);
        el.dataset.despues = ref(i + 1);
      } else if (nodo.t === 'frac') {
        el = document.createElement('span');
        el.className = 'ex-frac';
        const n = this.dibujarLista(nodo.n, conCursor);
        n.classList.add('ex-num');
        const d = this.dibujarLista(nodo.d, conCursor);
        d.classList.add('ex-den');
        el.append(n, d);
      } else if (nodo.t === 'pot') {
        el = this.dibujarLista(nodo.e, conCursor);
        el.classList.add('ex-pot');
      } else if (nodo.t === 'raiz') {
        el = document.createElement('span');
        el.className = 'ex-raiz';
        if (nodo.i !== null) {
          const ind = this.dibujarLista(nodo.i, conCursor);
          ind.classList.add('ex-indice');
          el.append(ind);
        }
        // El símbolo √ se dibuja como trazo que se estira con el contenido.
        const signo = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        signo.setAttribute('class', 'ex-radical');
        signo.setAttribute('viewBox', '0 0 10 20');
        signo.setAttribute('preserveAspectRatio', 'none');
        signo.setAttribute('aria-hidden', 'true');
        const trazo = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        trazo.setAttribute('d', 'M0.5 12.5 L3 11 L5.6 19 L9.6 1');
        signo.append(trazo);
        const cuerpo = this.dibujarLista(nodo.b, conCursor);
        cuerpo.classList.add('ex-radicando');
        el.append(signo, cuerpo);
      }
      caja.append(el);
    });
    if (cursorAqui(lista.length)) ponerCursor();
    if (esRaiz) caja.dataset.ref = ref(lista.length);
    return caja;
  }

  // Coloca el cursor según el elemento tocado (antes o después según el lado).
  tocar(elemento, x) {
    const objetivo = elemento.closest('[data-ref]');
    if (!objetivo || !this.refs) return false;
    let idx = objetivo.dataset.ref;
    if (objetivo.dataset.despues !== undefined) {
      const caja = objetivo.getBoundingClientRect();
      if (x > caja.left + caja.width / 2) idx = objetivo.dataset.despues;
    }
    const r = this.refs[Number(idx)];
    if (!r) return false;
    this.cursor = { hueco: r.hueco, pos: r.pos };
    return true;
  }
}

function claseSigno(v) {
  if (v === '+') return ' s-pos';
  if (v === '-') return ' s-neg';
  if (v === '|') return ' s-plec';
  return '';
}

// Comprueba que un árbol importado (del almacenamiento local) tenga la forma esperada.
function validar(lista) {
  if (!Array.isArray(lista)) throw new Error('árbol no válido');
  return lista.map((n) => {
    if (n?.t === 'c' && typeof n.v === 'string' && n.v.length >= 1 && n.v.length <= 2) return { t: 'c', v: n.v };
    if (n?.t === 'ans') return { t: 'ans' };
    if (n?.t === 'frac') return { t: 'frac', n: validar(n.n), d: validar(n.d) };
    if (n?.t === 'pot') return { t: 'pot', e: validar(n.e) };
    if (n?.t === 'raiz') return { t: 'raiz', i: n.i === null ? null : validar(n.i), b: validar(n.b) };
    throw new Error('árbol no válido');
  });
}
