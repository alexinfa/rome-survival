import { CONFIG, PAL } from '../config.js';
import { SFX } from '../engine/audio.js';

/**
 * Schermata di testo generica (intro livello, livello completato, vittoria).
 * `image`: immagine sotto il testo (array di frame, animati a 4 al secondo),
 * ingrandita `imageScale` volte.
 */
export class MessageScene {
  constructor(game, {
    title,
    subtitle = '',
    lines = [],
    prompt = 'PREMI INVIO',
    titleColor = PAL.yellow,
    titleScale = 2,
    image = null,
    imageScale = 3,
    onConfirm,
  }) {
    this.game = game;
    Object.assign(this, { title, subtitle, lines, prompt, titleColor, titleScale, image, imageScale, onConfirm });
    this.time = 0;
  }

  update(dt) {
    this.time += dt;
    // Breve attesa per evitare di saltare la schermata per sbaglio.
    if (this.time > 0.4 && this.game.input.wasPressed('confirm')) {
      SFX.select();
      this.onConfirm();
    }
  }

  draw(r) {
    const cx = CONFIG.WIDTH / 2;
    r.clear(PAL.black);

    let y = 50;
    r.text(this.title, cx, y, {
      scale: this.titleScale, align: 'center', color: this.titleColor, shadow: PAL.darkGray,
    });
    y += 6 * this.titleScale + 8;

    if (this.subtitle) {
      r.text(this.subtitle, cx, y, { align: 'center', color: PAL.white });
      y += 20;
    }

    for (const line of this.lines) {
      if (line) r.text(line, cx, y, { align: 'center', color: PAL.lightGray });
      y += 10;
    }

    if (this.image?.length) {
      const frame = this.image[Math.floor(this.time * 4) % this.image.length];
      const s = this.imageScale;
      r.sprite(frame, Math.round(cx - (frame.width * s) / 2), y + 6, { scale: s });
    }

    if (Math.floor(this.time * 2) % 2 === 0) {
      r.text(this.prompt, cx, CONFIG.HEIGHT - 30, { align: 'center', color: PAL.white });
    }
  }
}
