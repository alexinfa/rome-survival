// Musica in loop da file audio (assets/sounds/), suonata con la Web Audio API.
//
// Un brano è { file, volume } (vedi js/music/index.js). Il file si scarica e
// si decodifica la prima volta che serve; poi resta in memoria.
//
// Uso:  Music.update(brano, suona)   a ogni update della scena:
//         suona = true  -> parte dall'inizio (se non stava già suonando)
//         suona = false -> si ferma subito
//       Music.stop()                 ferma tutto (cambio di scena)

import { audioContext, isMuted } from './audio.js';

const buffers = new Map(); // file -> AudioBuffer (o null se il caricamento è fallito)
const loading = new Map(); // file -> Promise in corso

function load(ctx, file) {
  if (!loading.has(file)) {
    const p = fetch(file)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.arrayBuffer();
      })
      .then((data) => ctx.decodeAudioData(data))
      .then((buf) => buffers.set(file, buf))
      .catch((err) => {
        console.warn(`Musica '${file}' non caricata:`, err);
        buffers.set(file, null); // il gioco va avanti senza musica
      });
    loading.set(file, p);
  }
}

class MusicPlayer {
  constructor() {
    this.song = null;
    this.src = null;   // sorgente in riproduzione
    this.out = null;   // guadagno del brano in corso
  }

  get playing() {
    return this.src !== null;
  }

  update(song, play) {
    const ctx = audioContext();
    if (!ctx || !song || !play || isMuted()) {
      this.stop();
      return;
    }
    if (this.song !== song) this.stop();
    if (this.src) return;
    this.song = song;
    if (!buffers.has(song.file)) {
      load(ctx, song.file); // parte appena il file è pronto (a un update successivo)
      return;
    }
    const buf = buffers.get(song.file);
    if (buf) this.begin(ctx, song, buf);
  }

  begin(ctx, song, buf) {
    this.out = ctx.createGain();
    this.out.gain.value = song.volume ?? 1;
    this.out.connect(ctx.destination);
    this.src = ctx.createBufferSource();
    this.src.buffer = buf;
    this.src.loop = true;
    this.src.connect(this.out);
    this.src.start(ctx.currentTime + 0.05);
  }

  /** Ferma il brano subito (breve dissolvenza per non fare "clic"). */
  stop() {
    const ctx = audioContext();
    if (this.src && ctx) {
      const { src, out } = this;
      out.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
      setTimeout(() => {
        src.stop();
        out.disconnect();
      }, 200);
    }
    this.src = null;
    this.out = null;
    this.song = null;
  }
}

export const Music = new MusicPlayer();
