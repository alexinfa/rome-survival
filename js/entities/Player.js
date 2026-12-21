import { CONFIG } from '../config.js';
import { SPRITES } from '../gfx/sprites.js';

const FRAME_TIME = 0.15; // secondi per frame di camminata
const T = CONFIG.TILE;

/**
 * Il personaggio controllato dal giocatore. Con `opts` diventa un veicolo:
 *   sprites      { down, up, side } (2 frame ciascuno; side = verso destra)
 *   speed        pixel al secondo
 *   hitbox       area di collisione
 *   cornerAssist pixel entro cui si viene allineati alla griglia per
 *                imboccare una strada larga una casella (0 = disattivato)
 */
export class Player {
  constructor(x, y, opts = {}) {
    this.x = x; // angolo in alto a sinistra dello sprite 16x16
    this.y = y;
    this.sprites = opts.sprites ?? null; // null = SPRITES.player (anche da PNG)
    this.speed = opts.speed ?? CONFIG.PLAYER_SPEED;
    // A piedi l'area di collisione copre solo la parte bassa (i "piedi"):
    // così il pupazzetto può sovrapporsi un po' ai muri sopra di lui.
    this.hitbox = opts.hitbox ?? { ox: 3, oy: 7, w: 10, h: 8 };
    this.cornerAssist = opts.cornerAssist ?? 0;
    this.facing = 'down';
    this.moving = false;
    this.animTime = 0;
  }

  box(x = this.x, y = this.y) {
    const { ox, oy, w, h } = this.hitbox;
    return { x: x + ox, y: y + oy, w, h };
  }

  update(dt, level) {
    this.blocked = false; // diventa true se un ostacolo ha fermato il movimento
    const input = level.game.input;
    let dx = 0;
    let dy = 0;
    if (input.isDown('left')) dx -= 1;
    if (input.isDown('right')) dx += 1;
    if (input.isDown('up')) dy -= 1;
    if (input.isDown('down')) dy += 1;

    this.moving = dx !== 0 || dy !== 0;
    if (!this.moving) {
      this.animTime = 0;
      return;
    }

    this.updateFacing(dx, dy);
    if (dx && dy) {
      dx *= Math.SQRT1_2;
      dy *= Math.SQRT1_2;
    }
    const step = this.speed * dt;
    // Movimento separato per asse: permette di "scivolare" lungo i muri.
    this.moveAxis(dx * step, 0, level);
    this.moveAxis(0, dy * step, level);
    this.animTime += dt;
  }

  updateFacing(dx, dy) {
    const h = dx < 0 ? 'left' : dx > 0 ? 'right' : null;
    const v = dy < 0 ? 'up' : dy > 0 ? 'down' : null;
    if (h && v) {
      if (this.facing !== h && this.facing !== v) this.facing = h;
    } else {
      this.facing = h || v;
    }
  }

  moveAxis(dx, dy, level) {
    if (!dx && !dy) return;
    if (!level.collides(this.box(this.x + dx, this.y + dy), dx, dy)) {
      this.x += dx;
      this.y += dy;
      return;
    }
    // Bloccato: avanza a piccoli passi fino a toccare l'ostacolo.
    this.blocked = true;
    const sx = Math.sign(dx);
    const sy = Math.sign(dy);
    const startX = this.x;
    const startY = this.y;
    let remaining = Math.abs(dx || dy);
    while (remaining > 0) {
      const s = Math.min(1, remaining);
      const nx = this.x + sx * s;
      const ny = this.y + sy * s;
      if (level.collides(this.box(nx, ny), sx, sy)) break;
      this.x = nx;
      this.y = ny;
      remaining -= s;
    }
    if (this.cornerAssist && this.x === startX && this.y === startY) this.nudge(dx, dy, level);
  }

  /**
   * Bloccato contro un angolo: se l'allineamento alla casella sull'altro asse
   * è vicino e da allineati si potrebbe proseguire, scivola verso di esso.
   */
  nudge(dx, dy, level) {
    const axis = dx ? 'y' : 'x';
    const pos = this[axis];
    const target = Math.round(pos / T) * T;
    const diff = target - pos;
    if (!diff || Math.abs(diff) > this.cornerAssist) return;

    const ax = dx ? this.x + Math.sign(dx) : target;
    const ay = dy ? this.y + Math.sign(dy) : target;
    if (level.collides(this.box(ax, ay), dx, dy)) return;

    const step = Math.sign(diff) * Math.min(Math.abs(diff), Math.abs(dx || dy));
    const nx = axis === 'x' ? this.x + step : this.x;
    const ny = axis === 'y' ? this.y + step : this.y;
    if (!level.collides(this.box(nx, ny), nx - this.x, ny - this.y)) {
      this.x = nx;
      this.y = ny;
    }
  }

  draw(r, ox, oy) {
    if (this.shake) ox += Math.round(Math.sin(this.shake * 60)); // sobbalzo sulla buca
    const frame = this.moving ? Math.floor(this.animTime / FRAME_TIME) % 2 : 0;
    const sprites = this.sprites ?? SPRITES.player;
    const set = this.facing === 'up' ? sprites.up
      : this.facing === 'down' ? sprites.down
        : sprites.side;
    r.sprite(set[frame], this.x + ox, this.y + oy, { flipX: this.facing === 'left' });
  }
}
