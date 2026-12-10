import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluar, Pleccativo, ErrorPleccativo, NEGATIVO, PLECCATIVO, POSITIVO } from '../public/pleccativo.js';

const r = (expr) => evaluar(expr).toString();

test('notación y cero', () => {
  assert.equal(r('|3'), '|3');
  assert.equal(r('-2.5'), '-2.5');
  assert.equal(r('4'), '+4');
  assert.equal(r('+3'), '+3');
  assert.equal(r('0'), '0');
  assert.equal(r('|0'), '0');
  assert.equal(r('-0'), '0');
  assert.equal(r('|1,5'), '|1.5');
  assert.equal(new Pleccativo(0, PLECCATIVO).signo, POSITIVO);
});

test('rotaciones unarias', () => {
  assert.equal(r('-(4)'), '-4');
  assert.equal(r('-(-4)'), '|4');
  assert.equal(r('-(-(-4))'), '+4');
  assert.equal(r('~4'), '|4');
  assert.equal(r('~(~4)'), '-4');
  assert.equal(r('-(~4)'), '+4');
  assert.equal(r('-(-2)'), '|2');
  assert.equal(r('~(|3)'), '-3');
  assert.equal(r('-(0)'), '0');
  assert.equal(r('~0'), '0');
});

test('suma por cancelación (documentación de la librería)', () => {
  assert.equal(r('|2 + |3'), '|5');
  assert.equal(r('+5 + |2'), '+3');
  assert.equal(r('|5 + -2'), '|3');
  assert.equal(r('+4 + |4'), '0');
  assert.equal(r('|5 + 2'), '|3');
  assert.equal(r('5 + |2'), '+3');
  assert.equal(r('+3 + -3'), '0');
  assert.equal(r('-3 + |3'), '0');
});

test('ejemplo viral de X: |3 + 4 = 1 y |3 - 4 = -1', () => {
  assert.equal(r('|3 + 4'), '+1');
  assert.equal(r('|3 - 4'), '-1');
});

test('resta', () => {
  assert.equal(r('+5 - +2'), '+3');
  assert.equal(r('+5 - -2'), '+3');
  assert.equal(r('+5 - |2'), '+7');
  assert.equal(r('-2 - -5'), '|3');
  assert.equal(r('|4 - |4'), '0');
  assert.equal(r('5-2'), '+3');
});

test('pleccación binaria', () => {
  assert.equal(r('+5 | +2'), '+3');
  assert.equal(r('+5 | -2'), '+7');
  assert.equal(r('|5 | +2'), '|7');
  assert.equal(r('|4 | |4'), '0');
});

test('multiplicación', () => {
  assert.equal(r('-2 × -3'), '|6');
  assert.equal(r('-2 × |3'), '+6');
  assert.equal(r('|2 × |3'), '-6');
  assert.equal(r('3 × |4'), '|12');
  assert.equal(r('-3 × -4'), '|12');
  assert.equal(r('|5 × 0'), '0');
  assert.equal(r('|3 * -2'), '+6');
  assert.equal(r('|3 * |3'), '-9');
});

test('división', () => {
  assert.equal(r('+6 ÷ -2'), '|3');
  assert.equal(r('+6 ÷ |2'), '-3');
  assert.equal(r('|6 ÷ -2'), '-3');
  assert.equal(r('|6 ÷ |2'), '+3');
  assert.equal(r('6 / -2'), '|3');
  assert.throws(() => evaluar('5 ÷ 0'), ErrorPleccativo);
  assert.throws(() => evaluar('5 ÷ |0'), ErrorPleccativo);
  assert.equal(r('0 ÷ |7'), '0');
});

test('potencias enteras', () => {
  assert.equal(r('-2^0'), '+1');
  assert.equal(r('-2^1'), '-2');
  assert.equal(r('-2^2'), '|4');
  assert.equal(r('-2^3'), '+8');
  assert.equal(r('-2^-1'), '|0.5');
  assert.equal(r('|2^2'), '-4');
  assert.equal(r('|2^3'), '+8');
  assert.equal(r('|2^-1'), '-0.5');
  assert.equal(r('0^0'), '+1');
  assert.equal(r('0^3'), '0');
  assert.equal(r('(-2)^2'), '|4');
  assert.equal(r('-2**2'), '|4');
  assert.equal(r('|2^(-1)'), '-0.5');
  assert.throws(() => evaluar('0^-1'), ErrorPleccativo);
  assert.throws(() => evaluar('2^1.5'), ErrorPleccativo);
  assert.throws(() => evaluar('2^|1'), ErrorPleccativo);
  assert.throws(() => evaluar('2^2^2'), ErrorPleccativo);
});

test('la suma no es asociativa: se evalúa de izquierda a derecha', () => {
  assert.equal(r('+5 + -3 + |2'), '0');
  assert.equal(r('(+5 + -3) + |2'), '0');
  assert.equal(r('+5 + (-3 + |2)'), '+4');
});

test('precedencia: × y ÷ antes que + - |', () => {
  assert.equal(r('|3 + 2 × -2'), '-1'); // 2 × -2 = -4; |3 + -4 = -1
});

test('errores de sintaxis', () => {
  for (const malo of ['', '   ', '(2', '2)', '2 +', '× 3', '2..3', '1,2,3', 'abc', '2 3', '()']) {
    assert.throws(() => evaluar(malo), ErrorPleccativo, malo);
  }
});

test('resultados demasiado grandes dan error, no Infinity', () => {
  assert.throws(() => evaluar('10^400'), ErrorPleccativo);
});

test('formato sin ruido de coma flotante', () => {
  assert.equal(r('0.1 + 0.2'), '+0.3');
  assert.equal(r('1 ÷ 3'), '+0.333333333333');
});

test('desdeReal', () => {
  assert.equal(Pleccativo.desdeReal(-5).signo, NEGATIVO);
  assert.equal(Pleccativo.desdeReal(5).toString(), '+5');
  assert.equal(Pleccativo.desdeReal(0).toString(), '0');
});
