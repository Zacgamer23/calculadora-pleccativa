# Calculadora pleccativa

Calculadora web de **números pleccativos** (`|3`), el «tercer tipo de número» del meme
que se hizo viral en X a finales de noviembre de 2026: además de positivos (`+3`) y
negativos (`-3`), existen los pleccativos (`|3`).

Es un meme, no matemáticas de verdad. Como el autor original no definió reglas, la
calculadora usa el sistema coherente de la librería
[pleccative](https://github.com/davep/pleccative) de Dave Pearson (MIT) y se comprueba
con los casos de prueba de esa librería.

## Reglas

Los tres signos salen del 0 separados 120°: `+` (0°), `-` (120°) y `|` (240°).

| ×  | +  | -  | \| |
|----|----|----|----|
| +  | +  | -  | \| |
| -  | -  | \| | +  |
| \| | \| | +  | -  |

- **Multiplicar / dividir:** las cantidades se multiplican o dividen y los signos giran
  según la tabla (sumando o restando posiciones módulo 3). `-2 × -3 = |6`
- **Sumar:** mismo signo → se suman (`|2 + |3 = |5`); distinto signo → se anulan y gana
  el mayor (`|3 + 4 = +1`, `+3 + |3 = 0`).
- **Restar:** `a - b = a + (-b)`. **Pleccar:** `a | b = a + (~b)`.
- `-x` gira el signo + → - → | → +; `~x` lo gira al revés.
- **Potencias** con exponente entero: `(-2)^2 = |4`, `(-2)^3 = +8`.
- La suma no es asociativa: la calculadora evalúa de izquierda a derecha, con × y ÷
  antes que + - |. Un signo pegado a un número forma parte de él (`-2^2 = |4`).

## Estructura

```
public/            sitio estático (sin dependencias ni compilación)
  pleccativo.js    reglas y evaluador de expresiones
  app.js           interfaz
test/              pruebas
scripts/construir-worker.mjs  empaqueta public/ dentro de un Worker (dist/worker.js)
wrangler.jsonc     configuración de Cloudflare Workers
```

## Desarrollo

```bash
npm test                      # pruebas de las reglas (Node 20+)
node test/navegador.cjs       # prueba de la interfaz con Playwright/Chromium
npx wrangler dev              # servidor local
npx wrangler deploy           # construir y publicar en Cloudflare
```

## Web publicada

https://calculadora-pleccativa.calculadora-pleccativa.workers.dev

## Licencia

MIT. Las reglas siguen la librería [pleccative](https://github.com/davep/pleccative)
(MIT, © 2026 Dave Pearson).
