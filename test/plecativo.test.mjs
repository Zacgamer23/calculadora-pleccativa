import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluar, Plecativo, ErrorPlecativo, Magnitud, partesDecimales, NEGATIVO, PLECATIVO, POSITIVO } from '../public/plecativo.js';

const r = (expr, ctx) => evaluar(expr, ctx).toString();
const falla = (expr, patron) => assert.throws(() => evaluar(expr), (e) => e instanceof ErrorPlecativo && (!patron || patron.test(e.message)), expr);

test('notación y cero', () => {
  assert.equal(r('|3'), '|3');
  assert.equal(r('-2.5'), '-5/2');
  assert.equal(r('4'), '+4');
  assert.equal(r('+3'), '+3');
  assert.equal(r('0'), '0');
  assert.equal(r('|0'), '0');
  assert.equal(r('-0'), '0');
  assert.equal(r('|1,5'), '|3/2');
  assert.equal(new Plecativo(0, PLECATIVO).signo, POSITIVO);
});

test('rotaciones con los signos como prefijo', () => {
  assert.equal(r('-(4)'), '-4');
  assert.equal(r('-(-4)'), '|4');
  assert.equal(r('-(-(-4))'), '+4');
  assert.equal(r('|(4)'), '|4');
  assert.equal(r('|(|4)'), '-4');
  assert.equal(r('-(|4)'), '+4');
  assert.equal(r('|(|3)'), '-3');
  assert.equal(r('-(0)'), '0');
  assert.equal(r('|(0)'), '0');
  falla('~4', /Carácter no válido/); // el antiguo ~ ya no existe: | hace lo mismo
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

test('plecación binaria', () => {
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
  falla('5 ÷ 0', /dividir entre 0/);
  falla('5 ÷ |0', /dividir entre 0/);
  assert.equal(r('0 ÷ |7'), '0');
});

test('fracciones exactas', () => {
  assert.equal(r('0.1 + 0.2'), '+3/10');
  assert.equal(r('1 ÷ 3'), '+1/3');
  assert.equal(r('1÷3 + 1÷6'), '+1/2');
  assert.equal(r('(|1÷2) × (-2÷3)'), '+1/3');
  assert.equal(r('(|3÷4) + 1÷4'), '|1/2');
  assert.equal(r('(2÷3) ÷ (|4÷9)'), '-3/2');
  assert.equal(r('1.5e-3 + 1'), '+2003/2000');
});

test('potencias enteras', () => {
  assert.equal(r('-2^0'), '+1');
  assert.equal(r('-2^1'), '-2');
  assert.equal(r('-2^2'), '|4');
  assert.equal(r('-2^3'), '+8');
  assert.equal(r('-2^-1'), '|1/2');
  assert.equal(r('|2^2'), '-4');
  assert.equal(r('|2^3'), '+8');
  assert.equal(r('|2^-1'), '-1/2');
  assert.equal(r('0^0'), '+1');
  assert.equal(r('0^3'), '0');
  assert.equal(r('(-2)^2'), '|4');
  assert.equal(r('-2**2'), '|4');
  assert.equal(r('2^3^2'), '+512'); // de derecha a izquierda: 2^(3^2)
  assert.equal(r('(2÷3)^2'), '+4/9');
  falla('0^-1', /potencia negativa/);
  falla('2^|1', /exponente no puede ser plecativo/);
  falla('10^400', /demasiado grande/);
});

test('raíces: una sola raíz si el índice no es múltiplo de 3', () => {
  assert.equal(r('√(9)'), '+3');
  assert.equal(r('√(9÷4)'), '+3/2');
  assert.equal(r('√(-4)'), '|2'); // porque (|2)² = -4
  assert.equal(r('√(|4)'), '-2'); // porque (-2)² = |4
  assert.equal(r('raiz(5;-32)'), '|2'); // (|2)^5 = -32
  assert.equal(r('raiz(4;|16)'), '|2'); // (|2)^4 = |16, y (-2)^4 = -16
  assert.equal(r('raiz(4;-16)'), '-2');
  for (const x of ['-7', '|7', '+7', '|2÷9']) {
    for (const k of [2, 4, 5, 7]) {
      const raiz = evaluar(`raiz(${k};${x})`);
      assert.ok(raiz.potenciaEntera(k).igual(evaluar(x)), `(raíz ${k} de ${x})^${k} = ${x}`);
    }
  }
});

test('raíces: índice múltiplo de 3', () => {
  assert.equal(r('raiz(3;8)'), '+2');
  const todas = evaluar('8').raices(3).map(String);
  assert.deepEqual(todas, ['+2', '-2', '|2']); // las tres elevadas al cubo dan +8
  for (const s of todas) assert.equal(r(`(${s})^3`), '+8');
  falla('raiz(3;-8)', /no existe/);
  falla('raiz(6;|64)', /no existe/);
  falla('raiz(0;4)', /índice/);
  falla('raiz(1÷2;4)', /índice/);
});

test('potencias fraccionarias', () => {
  assert.equal(r('8^(2÷3)'), '+4');
  assert.equal(r('(|4)^(1÷2)'), '-2');
  assert.equal(r('4^(-1÷2)'), '+1/2');
  falla('(|8)^(1÷3)', /no existe/);
});

test('valores aproximados (π y raíces no exactas)', () => {
  const raiz2 = evaluar('√(2)');
  assert.equal(raiz2.exacto, false);
  assert.equal(raiz2.toString(), '+1.41421356237');
  assert.equal(r('√(2)^2'), '+2'); // aproximado, sin ruido 2.0000000000000004
  assert.equal(r('√(2) × √(2) - 2'), '0'); // la cancelación tolera el redondeo
  assert.equal(r('2π'), '+6.28318530718');
  assert.equal(r('2^π'), '+8.82497782708');
  falla('(-2)^π', /exponentes exactos/);
});

test('raíz entera exacta de números enormes', () => {
  const grande = (3n ** 200n).toString();
  assert.equal(r(`raiz(2;${grande}^2)`), '+' + grande);
});

test('multiplicación implícita', () => {
  assert.equal(r('2√(9)'), '+6');
  assert.equal(r('(2)(3)'), '+6');
  assert.equal(r('-2(3)'), '-6');
  assert.equal(r('3ans', { ans: evaluar('|2') }), '|6');
});

test('ans', () => {
  assert.equal(r('ans + 4', { ans: evaluar('|3') }), '+1');
  falla('ans');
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
  for (const malo of ['', '   ', '(2', '2)', '2 +', '× 3', '2..3', '1,2,3', 'abc', '2 3', '()', '2 + □', 'raiz(2)']) {
    falla(malo);
  }
});

test('formato decimal', () => {
  const d = (txt) => partesDecimales(Magnitud.desdeTexto(txt));
  assert.deepEqual(d('0.5'), { mantisa: '0.5', exponente: 0 });
  assert.deepEqual(d('1234567.25'), { mantisa: '1234567.25', exponente: 0 });
  assert.deepEqual(d('0.000001'), { mantisa: '0.000001', exponente: 0 });
  assert.deepEqual(d('0.0000001'), { mantisa: '1', exponente: -7 });
  assert.deepEqual(d('1e20'), { mantisa: '1', exponente: 20 });
  assert.deepEqual(d('1234567890123456'), { mantisa: '1.23456789012', exponente: 15 });
  assert.deepEqual(partesDecimales(Magnitud.fraccion(2n, 3n)), { mantisa: '0.666666666667', exponente: 0 });
  assert.deepEqual(partesDecimales(Magnitud.fraccion(10n ** 30n, 7n)), { mantisa: '1.42857142857', exponente: 29 });
});

test('desde números normales', () => {
  assert.equal(new Plecativo(5, NEGATIVO).toString(), '-5');
  assert.equal(new Plecativo(2.5).toString(), '+5/2');
  assert.throws(() => new Plecativo(-1), ErrorPlecativo);
});
