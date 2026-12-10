# Calculadora plecativa

Calculadora web de **números plecativos** (`|3`), el «tercer tipo de número» del meme
que se hizo viral en X a finales de noviembre de 2026: además de positivos (`+3`) y
negativos (`-3`), existen los plecativos (`|3`). En inglés el meme se llama *pleccative numbers*.

Es un meme, no matemáticas de verdad. Como el autor original no definió reglas, la
calculadora usa el sistema coherente de la librería
[pleccative](https://github.com/davep/pleccative) de Dave Pearson (MIT) y se comprueba
con los casos de prueba de esa librería.

## Qué hace

- Pensada para el **móvil**: teclas grandes, vibración (Android y iPhone con iOS 18+),
  sonido sintetizado y animaciones cortas. Se puede instalar en la pantalla de inicio.
- **Ecuaciones** con una incógnita: `3 + x = 1` → `x = −2` y `x = |2`. Busca en los tres
  signos de x (entre 10⁻⁶ y 10⁶) y comprueba de forma exacta las soluciones fraccionarias.
- **Pantalla natural**: fracciones apiladas, exponentes elevados y raíces con su símbolo.
- **Fracciones exactas** (`1/3 + 1/6 = 1/2`), con cambio a decimal (S⇔D).
- **Modo científico**: xʸ (también con exponentes fraccionarios), x³, x⁻¹, ∛, ⁿ√, π y Ans.
- Pestañas aparte para **qué son** los plecativos y **cómo se usa** la calculadora.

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
- **Restar:** `a - b = a + (-b)`. **Plecar:** `a | b = a + (|b)`.
- `-x` gira el signo + → - → | → +; `|x` lo gira al revés (es el `~x` de la librería).
- **Potencias:** el signo gira (signo × exponente) pasos: `(-2)^2 = |4`, `(-2)^3 = +8`.
  Con exponente fraccionario, `x^(p/q) = (raíz q de x)^p`.
- **Raíces:** si el índice no es múltiplo de 3 hay exactamente una raíz
  (`√(-4) = |2`, `√(|4) = -2`); si es múltiplo de 3, solo los positivos tienen raíz y
  tienen tres (`∛8 = +2, -2 o |2`).
- La suma no es asociativa: la calculadora evalúa de izquierda a derecha, con potencias
  antes que × ÷, y × ÷ antes que + - |. Un signo pegado a un número forma parte de él
  (`-2² = |4`).

Las reglas de signos son las de la librería [pleccative](https://github.com/davep/pleccative);
las de fracciones, potencias fraccionarias y raíces se deducen de ellas.

## Estructura

```
public/            sitio estático (sin dependencias ni compilación)
  plecativo.js     números plecativos (fracciones exactas) y evaluador
  editor.js        editor con pantalla natural (fracciones, potencias, raíces)
  ecuaciones.js    solucionador de ecuaciones con x
  sonido.js        sonidos con Web Audio
  app.js           interfaz, vibración y efectos
test/              pruebas
scripts/construir-worker.mjs  empaqueta public/ dentro de un Worker (dist/worker.js)
wrangler.jsonc     configuración de Cloudflare Workers
```

## Desarrollo

```bash
npm test                      # pruebas de las reglas (Node 20+)
node test/navegador.cjs       # prueba de la interfaz en móviles simulados (Playwright)
npx wrangler dev              # servidor local
npx wrangler deploy           # construir y publicar en Cloudflare
```

## Web publicada

https://calculadora-pleccativa.calculadora-pleccativa.workers.dev

## Licencia

MIT. Las reglas siguen la librería [pleccative](https://github.com/davep/pleccative)
(MIT, © 2026 Dave Pearson).
