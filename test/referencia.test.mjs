// Casos extraídos de los tests de la librería de referencia "pleccative"
// (https://github.com/davep/pleccative, MIT), escritos como expresiones
// de la calculadora para comprobar a la vez las reglas y el analizador.
// El "~x" de la librería (girar 240°) se escribe aquí "|x", que es lo mismo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { evaluar } from '../public/plecativo.js';

const casos = JSON.parse(fs.readFileSync(new URL('./casos-referencia.json', import.meta.url)));

test(`coincide con la librería de referencia (${casos.length} casos)`, () => {
  for (const [expresion, esperado] of casos) {
    const obtenido = evaluar(expresion.replaceAll('~(', '|('));
    assert.ok(obtenido.igual(evaluar(esperado)), `${expresion} = ${obtenido} (esperado ${esperado})`);
  }
});
