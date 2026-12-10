// Casos extraídos de los tests de la librería de referencia "pleccative"
// (https://github.com/davep/pleccative, MIT), escritos como expresiones
// de la calculadora para comprobar a la vez las reglas y el analizador.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { evaluar } from '../public/pleccativo.js';

const casos = JSON.parse(fs.readFileSync(new URL('./casos-referencia.json', import.meta.url)));

test(`coincide con la librería de referencia (${casos.length} casos)`, () => {
  for (const [expresion, esperado] of casos) {
    assert.equal(evaluar(expresion).toString(), esperado, expresion);
  }
});
