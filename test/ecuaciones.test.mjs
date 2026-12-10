import test from 'node:test';
import assert from 'node:assert/strict';
import { resolverTexto } from '../public/ecuaciones.js';
import { evaluar, ErrorPlecativo } from '../public/plecativo.js';

const sols = (e) => resolverTexto(e).soluciones.map((s) => (s.exacta ? '' : '≈') + s.x.toString());

test('ecuaciones con una solución', () => {
  assert.deepEqual(sols('|3 + x = 1'), ['+4']);
  assert.deepEqual(sols('2x = |6'), ['|3']);
  assert.deepEqual(sols('-2x + 1 = |5'), ['-3']);
  assert.deepEqual(sols('x÷2 = 1÷3'), ['+2/3']);
  assert.deepEqual(sols('1÷x = |4'), ['-1/4']);
  assert.deepEqual(sols('(x+1)^2 = |9'), ['-4']);
  assert.deepEqual(sols('x×x = -4'), ['|2']);
});

test('ecuaciones con varias soluciones (dos opuestos, raíces cúbicas)', () => {
  assert.deepEqual(sols('3 + x = 1'), ['-2', '|2']);
  assert.deepEqual(sols('x^3 = 8'), ['+2', '-2', '|2']);
});

test('soluciones aproximadas, sin solución y cualquier número', () => {
  assert.deepEqual(sols('x^2 = 2'), ['≈+1.41421356237']);
  assert.deepEqual(sols('x + 1 = x'), []);
  assert.equal(resolverTexto('x - x = 0').todos, true);
});

test('cada solución exacta cumple la ecuación', () => {
  for (const e of ['|3 + x = 1', '3 + x = 1', 'x^3 = 8', '-2x + 1 = |5']) {
    const [izq, der] = e.split('=');
    for (const s of resolverTexto(e).soluciones) {
      assert.ok(evaluar(izq, { x: s.x }).igual(evaluar(der, { x: s.x })), `${e} con x = ${s.x}`);
    }
  }
});

test('errores de las ecuaciones', () => {
  assert.throws(() => resolverTexto('2 + 3'), /Falta el signo =/);
  assert.throws(() => resolverTexto('x = 1 = 2'), /Solo puede haber un signo =/);
  assert.throws(() => resolverTexto('2 = 3'), /no tiene ninguna x/);
  assert.throws(() => evaluar('x + 1'), ErrorPlecativo);
});
