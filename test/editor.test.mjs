import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Editor } from '../public/editor.js';
import { evaluar } from '../public/plecativo.js';

// Pulsa una secuencia de teclas como en la calculadora.
function teclear(ed, ...teclas) {
  for (const t of teclas) {
    if (t === 'frac') ed.fraccion();
    else if (t === 'x²') ed.potencia('2');
    else if (t === 'xʸ') ed.potencia();
    else if (t === '√') ed.raizN(null);
    else if (t === '∛') ed.raizN('3');
    else if (t === 'ⁿ√') ed.raizN('');
    else if (t === '◀') ed.izquierda();
    else if (t === '▶') ed.derecha();
    else if (t === '⌫') ed.borrar();
    else for (const c of t) ed.caracter(c);
  }
  return ed;
}
const valor = (ed) => evaluar(ed.aTexto()).toString();

test('fracción: el número anterior pasa a numerador', () => {
  const ed = teclear(new Editor(), '3', 'frac', '4');
  assert.equal(ed.aTexto(), '((3)÷(4))');
  assert.equal(valor(ed), '+3/4');
});

test('fracción vacía y salir con ▶', () => {
  const ed = teclear(new Editor(), 'frac', '1', '▶', '3', '▶', '+1');
  assert.equal(ed.aTexto(), '((1)÷(3))+1');
  assert.equal(valor(ed), '+4/3');
});

test('huecos vacíos dan error claro', () => {
  const ed = teclear(new Editor(), 'frac', '1');
  assert.equal(ed.aTexto(), '((1)÷(□))');
  assert.throws(() => evaluar(ed.aTexto()), /hueco/);
});

test('potencias', () => {
  assert.equal(valor(teclear(new Editor(), '-2', 'x²')), '|4');
  assert.equal(valor(teclear(new Editor(), '5-2', 'x²')), '+1'); // 5 − 4
  const ed = teclear(new Editor(), '2', 'xʸ', '10', '▶', '+1');
  assert.equal(ed.aTexto(), '2^(10)+1');
  assert.equal(valor(ed), '+1025');
  assert.equal(valor(teclear(new Editor(), '8', 'xʸ', 'frac', '2', '▶', '3')), '+4'); // 8^(2/3)
});

test('raíces', () => {
  assert.equal(valor(teclear(new Editor(), '√', '-4')), '|2');
  assert.equal(valor(teclear(new Editor(), '∛', '27')), '+3');
  const ed = teclear(new Editor(), 'ⁿ√', '5', '▶', '-32');
  assert.equal(ed.aTexto(), 'raiz(5;-32)');
  assert.equal(valor(ed), '|2');
  assert.equal(valor(teclear(new Editor(), '2', '√', '9')), '+6'); // 2√9
});

test('borrar: dentro de estructuras y deshacer fracciones', () => {
  const ed = teclear(new Editor(), '12', 'frac');
  assert.equal(ed.aTexto(), '((12)÷(□))');
  ed.borrar(); // denominador vacío: se deshace la fracción
  assert.equal(ed.aTexto(), '12');
  teclear(ed, '√', '9', '▶');
  assert.equal(ed.aTexto(), '12√(9)');
  ed.borrar(); // entra en la raíz
  ed.borrar(); // borra el 9
  assert.equal(ed.aTexto(), '12√(□)');
  ed.borrar(); // raíz vacía: desaparece
  assert.equal(ed.aTexto(), '12');
  ed.borrar(); ed.borrar(); ed.borrar();
  assert.ok(ed.estaVacio());
});

test('navegar con ◀ ▶ dentro de una fracción', () => {
  const ed = teclear(new Editor(), '1', 'frac', '2', '▶', '+5');
  teclear(ed, '◀', '◀', '◀', '7'); // el tercer ◀ entra en el denominador, detrás del 2
  assert.equal(ed.aTexto(), '((1)÷(27))+5');
  teclear(ed, '◀', '◀', '◀', '9'); // ◀ desde el principio del denominador va al numerador
  assert.equal(ed.aTexto(), '((19)÷(27))+5');
});

test('Ans y fijar su valor para el historial', () => {
  const ed = new Editor();
  ed.ans();
  teclear(ed, '+4');
  assert.equal(ed.aTexto(), 'ans+4');
  assert.equal(evaluar(ed.aTexto(), { ans: evaluar('|3') }).toString(), '+1');
  const fijo = new Editor();
  fijo.importar(ed.fijarAns(evaluar('|3÷2').aExpresion()));
  assert.equal(fijo.aTexto(), '(|3÷2)+4');
  assert.equal(valor(fijo), '+5/2');
});

test('importar rechaza árboles con forma rara', () => {
  const ed = new Editor();
  assert.throws(() => ed.importar([{ t: 'script', v: 'x' }]));
  assert.throws(() => ed.importar('nada'));
  ed.importar([{ t: 'frac', n: [{ t: 'c', v: '1' }], d: [{ t: 'c', v: '2' }] }]);
  assert.equal(valor(ed), '+1/2');
});
