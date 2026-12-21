// Effetti sonori "chiptune" generati al volo con la Web Audio API:
// niente file audio da caricare.

let actx = null;
let muted = false;

export function unlockAudio() {
  try {
    if (!actx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      actx = new AC();
    }
    if (actx.state === 'suspended') actx.resume();
  } catch {
    // audio non disponibile: il gioco funziona comunque
  }
}

export function toggleMute() {
  muted = !muted;
  return muted;
}

export function isMuted() {
  return muted;
}

/** Contesto audio (null finché il giocatore non preme un tasto). */
export function audioContext() {
  return actx;
}

function tone(freq, dur, { type = 'square', vol = 0.06, delay = 0, slide = 0 } = {}) {
  if (!actx || muted) return;
  const t0 = actx.currentTime + delay;
  const osc = actx.createOscillator();
  const gain = actx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slide) osc.frequency.linearRampToValueAtTime(Math.max(20, freq + slide), t0 + dur);
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain).connect(actx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

const sequence = (notes, dur, gap, opts = {}) =>
  notes.forEach((f, i) => tone(f, dur, { ...opts, delay: (opts.delay ?? 0) + i * gap }));

// Rumore bianco (un secondo, riusato) per colpi, folla, martello pneumatico...
let noiseBuffer = null;
function noise(dur, { vol = 0.08, delay = 0, freq = 1000, q = 1, type = 'bandpass', attack = 0.005 } = {}) {
  if (!actx || muted) return;
  if (!noiseBuffer) {
    noiseBuffer = actx.createBuffer(1, actx.sampleRate, actx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const t0 = actx.currentTime + delay;
  const src = actx.createBufferSource();
  src.buffer = noiseBuffer;
  src.loop = true;
  const filter = actx.createBiquadFilter();
  filter.type = type;
  filter.frequency.setValueAtTime(freq, t0);
  filter.Q.value = q;
  const gain = actx.createGain();
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.linearRampToValueAtTime(vol, t0 + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(gain).connect(actx.destination);
  src.start(t0, Math.random() * 0.5);
  src.stop(t0 + dur + 0.02);
}

/** Fischietto del vigile: fischio con il trillo (vibrato veloce). */
function whistleBlast(delay, dur) {
  if (!actx || muted) return;
  const t0 = actx.currentTime + delay;
  const osc = actx.createOscillator();
  const lfo = actx.createOscillator();
  const depth = actx.createGain();
  const gain = actx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(2600, t0);
  lfo.frequency.setValueAtTime(28, t0);
  depth.gain.setValueAtTime(180, t0);
  lfo.connect(depth).connect(osc.frequency);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.linearRampToValueAtTime(0.09, t0 + 0.02);
  gain.gain.setValueAtTime(0.09, t0 + dur - 0.04);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain).connect(actx.destination);
  for (const node of [osc, lfo]) {
    node.start(t0);
    node.stop(t0 + dur + 0.02);
  }
  noise(dur, { vol: 0.02, delay, freq: 3000, q: 2 }); // il soffio
}

export const SFX = {
  select: () => tone(660, 0.06),
  pickup: () => sequence([988, 1319], 0.08, 0.05),
  door: () => tone(220, 0.25, { type: 'sawtooth', slide: -140, vol: 0.05 }),
  mission: () => sequence([523, 659, 784, 1047], 0.09, 0.08),
  hurt: () => tone(220, 0.3, { type: 'sawtooth', slide: -160, vol: 0.07 }),
  heal: () => sequence([659, 784, 988, 1319], 0.1, 0.09, { type: 'triangle', vol: 0.1 }),
  gameOver: () => sequence([392, 330, 262, 196], 0.18, 0.16, { type: 'triangle', vol: 0.12 }),
  level: () => sequence([523, 659, 784, 1047, 784, 1047], 0.12, 0.1, { type: 'triangle', vol: 0.12 }),

  // --- Suoni delle interruzioni ----------------------------------------------
  /** Avviso generico: "din-don". */
  notice: () => sequence([880, 659], 0.14, 0.12, { type: 'triangle', vol: 0.1 }),
  /** Navigatore: "bip-bip". */
  navigator: () => sequence([1175, 1175], 0.07, 0.11, { type: 'sine', vol: 0.08 }),
  /** Infrazione: fischietto del vigile (breve e lungo). */
  whistle: () => {
    whistleBlast(0, 0.16);
    whistleBlast(0.24, 0.55);
  },
  /** Lavori in corso: martello pneumatico. */
  jackhammer: () => {
    for (let i = 0; i < 26; i++) {
      const d = i * 0.045;
      noise(0.035, { vol: 0.09, delay: d, freq: 1800, q: 0.8 });
      tone(55, 0.03, { type: 'square', vol: 0.05, delay: d });
    }
  },
  /** Manifestazione: folla che rumoreggia, tamburo e coro "oh-oh". */
  crowd: () => {
    noise(1.4, { vol: 0.06, freq: 700, q: 0.7, attack: 0.25 });
    for (let i = 0; i < 4; i++) noise(0.12, { vol: 0.12, delay: 0.1 + i * 0.3, freq: 120, q: 1, type: 'lowpass' });
    sequence([294, 247, 294, 247], 0.22, 0.3, { type: 'sawtooth', vol: 0.025 });
  },
  /** Buca: colpo sordo. */
  bump: () => {
    tone(140, 0.2, { type: 'sine', vol: 0.18, slide: -100 });
    noise(0.15, { vol: 0.1, freq: 300, type: 'lowpass' });
  },
  /** Scontro: botta e lamiera. */
  crash: () => {
    noise(0.5, { vol: 0.16, freq: 900, q: 0.5 });
    tone(330, 0.35, { type: 'square', vol: 0.05, slide: -120 });
    tone(470, 0.25, { type: 'square', vol: 0.04, delay: 0.03, slide: -150 });
  },
  /** Bar e rosticceria: gente che mangia (morsi croccanti, "gnam"), poi il cuore. */
  munch: () => {
    [0, 0.17, 0.3, 0.52, 0.66, 0.9, 1.03].forEach((d, i) => {
      noise(0.07, { vol: 0.08, delay: d, freq: 1100 + (i % 3) * 400, q: 1.5 });
      tone(180 + (i % 2) * 40, 0.08, { type: 'triangle', vol: 0.05, delay: d + 0.02, slide: -60 });
    });
    sequence([659, 784, 988], 0.1, 0.09, { type: 'triangle', vol: 0.08, delay: 1.25 });
  },
};
