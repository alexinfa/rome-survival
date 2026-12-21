import { CONFIG, PAL } from '../config.js';
import { drawText, textWidth } from './font.js';

/**
 * Disegna su un canvas a bassa risoluzione e lo scala a schermo
 * con un fattore intero (pixel nitidi).
 * Il canvas ha ai lati due fasce nere larghe CONFIG.SIDE: le coordinate
 * restano quelle del gioco (0..WIDTH), le fasce sono a x < 0 e x >= WIDTH
 * (a destra c'è il telefono col navigatore).
 */
export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.width = CONFIG.WIDTH;
    this.height = CONFIG.HEIGHT;
    this.side = CONFIG.SIDE ?? 0;
    canvas.width = this.width + 2 * this.side;
    canvas.height = this.height;

    this.ctx = canvas.getContext('2d');
    this.ctx.imageSmoothingEnabled = false;
    this.ctx.translate(this.side, 0);

    this.fit();
    window.addEventListener('resize', () => this.fit());
  }

  fit() {
    const total = this.width + 2 * this.side;
    const ratio = Math.min(window.innerWidth / total, window.innerHeight / this.height);
    const scale = ratio >= 1 ? Math.floor(ratio) : ratio;
    this.canvas.style.width = `${total * scale}px`;
    this.canvas.style.height = `${this.height * scale}px`;
  }

  clear(color = PAL.black) {
    this.rect(-this.side, 0, this.width + 2 * this.side, this.height, PAL.black); // fasce laterali
    this.rect(0, 0, this.width, this.height, color);
  }

  rect(x, y, w, h, color, alpha = 1) {
    const { ctx } = this;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), w, h);
    ctx.globalAlpha = 1;
  }

  // Cornice di spessore 1px.
  frame(x, y, w, h, color) {
    this.rect(x, y, w, 1, color);
    this.rect(x, y + h - 1, w, 1, color);
    this.rect(x, y, 1, h, color);
    this.rect(x + w - 1, y, 1, h, color);
  }

  sprite(img, x, y, { flipX = false, scale = 1 } = {}) {
    const { ctx } = this;
    x = Math.round(x);
    y = Math.round(y);
    const w = img.width * scale;
    const h = img.height * scale;
    if (!flipX) {
      ctx.drawImage(img, x, y, w, h);
      return;
    }
    ctx.save();
    ctx.translate(x + w, y);
    ctx.scale(-1, 1);
    ctx.drawImage(img, 0, 0, w, h);
    ctx.restore();
  }

  text(str, x, y, { color = PAL.white, scale = 1, align = 'left', shadow = null } = {}) {
    const w = textWidth(str, scale);
    if (align === 'center') x -= Math.floor(w / 2);
    else if (align === 'right') x -= w;
    x = Math.round(x);
    y = Math.round(y);
    if (shadow) drawText(this.ctx, str, x + scale, y + scale, shadow, scale);
    drawText(this.ctx, str, x, y, color, scale);
  }

  // Esegue fn disegnando solo dentro il rettangolo indicato.
  clip(x, y, w, h, fn) {
    const { ctx } = this;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    fn();
    ctx.restore();
  }
}
