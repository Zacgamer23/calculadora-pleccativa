// Sonidos sintetizados con Web Audio (sin archivos): cada tecla es una nota.
// En iPhone, el sonido de las webs respeta el interruptor de silencio.

let ctx = null;
let salida = null;
let ruido = null;
let activo = true;

// Escala pentatónica: teclear números siempre suena bien.
const ESCALA = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98, 1760];

export function setActivo(v) {
  activo = v;
}

// Se llama en el primer toque: los navegadores solo dejan sonar audio tras un gesto.
export function desbloquear() {
  if (!activo) return;
  try {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC({ latencyHint: 'interactive' });
      const compresor = ctx.createDynamicsCompressor();
      compresor.threshold.value = -14;
      compresor.ratio.value = 4;
      salida = ctx.createGain();
      salida.gain.value = 0.55;
      salida.connect(compresor).connect(ctx.destination);
      // Ruido blanco para clics y barridos.
      ruido = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
      const datos = ruido.getChannelData(0);
      for (let i = 0; i < datos.length; i++) datos[i] = Math.random() * 2 - 1;
      // Un sonido vacío desbloquea el audio en iOS.
      const vacio = ctx.createBufferSource();
      vacio.buffer = ctx.createBuffer(1, 1, 22050);
      vacio.connect(ctx.destination);
      vacio.start(0);
    }
    if (ctx.state !== 'running') ctx.resume();
  } catch {
    ctx = null;
  }
}

const listo = () => activo && ctx && ctx.state === 'running';

// Nota con envolvente rápida (ataque corto, caída exponencial).
function nota(frec, { t = 0, dur = 0.12, tipo = 'triangle', vol = 0.35, desde = null, ataque = 0.004, destino = salida } = {}) {
  const ahora = ctx.currentTime + t;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = tipo;
  osc.frequency.setValueAtTime(desde ?? frec, ahora);
  if (desde) osc.frequency.exponentialRampToValueAtTime(frec, ahora + Math.min(0.05, dur / 2));
  g.gain.setValueAtTime(0.0001, ahora);
  g.gain.exponentialRampToValueAtTime(vol, ahora + ataque);
  g.gain.exponentialRampToValueAtTime(0.0001, ahora + dur);
  osc.connect(g).connect(destino);
  osc.start(ahora);
  osc.stop(ahora + dur + 0.02);
}

// Golpe de ruido filtrado (clic táctil, barridos).
function golpe({ t = 0, dur = 0.03, frec = 3000, q = 1, vol = 0.25, hasta = null, tipo = 'bandpass' } = {}) {
  const ahora = ctx.currentTime + t;
  const src = ctx.createBufferSource();
  src.buffer = ruido;
  const filtro = ctx.createBiquadFilter();
  filtro.type = tipo;
  filtro.Q.value = q;
  filtro.frequency.setValueAtTime(frec, ahora);
  if (hasta) filtro.frequency.exponentialRampToValueAtTime(hasta, ahora + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, ahora);
  g.gain.exponentialRampToValueAtTime(0.0001, ahora + dur);
  src.connect(filtro).connect(g).connect(salida);
  src.start(ahora);
  src.stop(ahora + dur + 0.02);
}

const semitono = (f, n) => f * 2 ** (n / 12);

export function cifra(d) {
  if (!listo()) return;
  const f = ESCALA[Number(d)] ?? ESCALA[0];
  nota(f, { desde: f * 1.5, dur: 0.11, vol: 0.32 });
  nota(f * 2, { dur: 0.05, tipo: 'sine', vol: 0.08 });
  golpe({ dur: 0.018, frec: 4200, vol: 0.12 });
}

export function signo(s) {
  if (!listo()) return;
  if (s === '+') {
    nota(784, { desde: 600, dur: 0.12, tipo: 'square', vol: 0.12 });
    nota(1175, { t: 0.04, dur: 0.1, vol: 0.18 });
  } else if (s === '-') {
    nota(523, { desde: 700, dur: 0.13, tipo: 'square', vol: 0.12 });
    nota(392, { t: 0.04, dur: 0.12, vol: 0.18 });
  } else {
    // | : brillo mágico (dos senos desafinados + armónico alto)
    nota(1318.5, { dur: 0.22, tipo: 'sine', vol: 0.2 });
    nota(1324, { dur: 0.22, tipo: 'sine', vol: 0.16 });
    nota(2637, { t: 0.03, dur: 0.16, tipo: 'sine', vol: 0.08 });
    nota(1976, { t: 0.06, dur: 0.14, tipo: 'triangle', vol: 0.1 });
  }
  golpe({ dur: 0.02, frec: 2500, vol: 0.1 });
}

export function madera() {
  if (!listo()) return;
  nota(900, { desde: 1400, dur: 0.07, tipo: 'sine', vol: 0.35 });
  golpe({ dur: 0.025, frec: 1800, q: 4, vol: 0.18 });
}

export function funcion() {
  if (!listo()) return;
  nota(1046.5, { desde: 1568, dur: 0.09, tipo: 'sine', vol: 0.25 });
  nota(1568, { t: 0.035, dur: 0.08, tipo: 'sine', vol: 0.15 });
}

export function borrar() {
  if (!listo()) return;
  nota(330, { desde: 520, dur: 0.08, tipo: 'triangle', vol: 0.25 });
  golpe({ dur: 0.03, frec: 900, vol: 0.12 });
}

export function todoFuera() {
  if (!listo()) return;
  golpe({ dur: 0.28, frec: 4000, hasta: 300, q: 2.5, vol: 0.35 });
  nota(200, { desde: 600, dur: 0.22, tipo: 'sine', vol: 0.2 });
}

// "=": acorde en arpegio. Sube de tono con la racha (dopamina).
export function igual(signoResultado, racha = 0) {
  if (!listo()) return;
  const base = semitono(523.25, Math.min(racha, 12));
  const acordes = [
    [0, 4, 7, 12], // positivo: mayor
    [0, 3, 7, 10], // negativo: menor con séptima
    [0, 4, 8, 11, 14, 19], // plecativo: aumentado, brillante
  ];
  const notas = acordes[signoResultado] ?? acordes[0];
  notas.forEach((n, i) => {
    nota(semitono(base, n), { t: i * 0.055, dur: 0.32, tipo: 'triangle', vol: 0.22 });
    nota(semitono(base, n + 12), { t: i * 0.055, dur: 0.2, tipo: 'sine', vol: 0.07 });
  });
  nota(semitono(base, -12), { dur: 0.35, tipo: 'sine', vol: 0.25 });
  golpe({ dur: 0.05, frec: 6000, vol: 0.14 });
  if (signoResultado === 2) {
    // destellos
    for (let i = 0; i < 6; i++) nota(semitono(base, 24 + ((i * 5) % 12)), { t: 0.3 + i * 0.05, dur: 0.12, tipo: 'sine', vol: 0.07 });
  }
}

export function cero() {
  if (!listo()) return;
  nota(880, { dur: 0.5, tipo: 'sine', vol: 0.25 });
  nota(1760, { dur: 0.3, tipo: 'sine', vol: 0.08 });
  golpe({ dur: 0.35, frec: 500, hasta: 5000, q: 3, vol: 0.15 });
}

export function error() {
  if (!listo()) return;
  nota(180, { desde: 260, dur: 0.16, tipo: 'square', vol: 0.12 });
  nota(120, { t: 0.13, desde: 170, dur: 0.22, tipo: 'square', vol: 0.12 });
  golpe({ dur: 0.08, frec: 400, q: 1, vol: 0.2 });
}

export function logro() {
  if (!listo()) return;
  [0, 4, 7, 12, 16].forEach((n, i) => nota(semitono(784, n), { t: i * 0.07, dur: 0.25, tipo: 'triangle', vol: 0.2 }));
  [12, 16, 19].forEach((n) => nota(semitono(784, n), { t: 0.4, dur: 0.6, tipo: 'sine', vol: 0.1 }));
}

export function racha(n) {
  if (!listo()) return;
  [0, 7, 12, 19].forEach((s, i) => nota(semitono(659.25, s + Math.min(n, 15)), { t: 0.32 + i * 0.045, dur: 0.14, tipo: 'square', vol: 0.06 }));
}

export function pestana() {
  if (!listo()) return;
  nota(1174.66, { desde: 900, dur: 0.07, tipo: 'sine', vol: 0.2 });
}

export function interruptor(encendido) {
  if (!listo()) return;
  if (encendido) { nota(660, { dur: 0.07, vol: 0.2 }); nota(990, { t: 0.06, dur: 0.1, vol: 0.2 }); }
  else { nota(990, { dur: 0.07, vol: 0.2 }); nota(660, { t: 0.06, dur: 0.1, vol: 0.2 }); }
}

export function abrir() {
  if (!listo()) return;
  golpe({ dur: 0.18, frec: 600, hasta: 3000, q: 2, vol: 0.15 });
}
