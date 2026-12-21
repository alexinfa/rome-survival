import { CONFIG } from '../config.js';

const T = CONFIG.TILE;

/**
 * Oggetto generico presente nel livello: oggetti da raccogliere, belvedere,
 * ostacoli fermi (buche) o in movimento (motorini, turisti).
 * `opts` arriva dal marker della mappa: dir, axis, speed, name, hitbox, speedScale.
 */
export class Entity {
  constructor(kind, def, x, y, opts = {}) {
    this.kind = kind;
    this.def = def;
    this.x = x;
    this.y = y;
    this.hitbox = opts.hitbox ?? def.hitbox ?? { ox: 2, oy: 2, w: 12, h: 12 };
    this.name = opts.name ?? null;
    this.removed = false;
    this.used = false; // belvedere già ammirato
    this.time = Math.random() * 10; // sfasa le animazioni tra oggetti

    const move = def.move;
    this.speed = 0;
    if (move) {
      this.axis = opts.axis ?? move.axis ?? 'x';
      this.dir = opts.dir ?? 1;
      this.speed = (opts.speed ?? move.speed) * (opts.speedScale ?? 1);
      this.mode = move.mode ?? 'bounce';
      this.stayOn = move.stayOn ? new Set(move.stayOn) : null;
    }
  }

  box(x = this.x, y = this.y) {
    const { ox, oy, w, h } = this.hitbox;
    return { x: x + ox, y: y + oy, w, h };
  }

  update(dt, level) {
    this.time += dt;
    if (!this.speed) return;

    const step = this.dir * this.speed * dt;
    const nx = this.axis === 'x' ? this.x + step : this.x;
    const ny = this.axis === 'y' ? this.y + step : this.y;

    if (this.mode === 'wrap') {
      // Esce da un bordo e rientra dall'altro, ignorando le caselle.
      const { pixelWidth: mw, pixelHeight: mh } = level.map;
      this.x = nx > mw ? -T : nx < -T ? mw : nx;
      this.y = ny > mh ? -T : ny < -T ? mh : ny;
      return;
    }

    // bounce: inverte la direzione davanti a un ostacolo.
    const box = this.box(nx, ny);
    const blocked = level.map.collides(box)
      || (this.stayOn && !level.map.onlyOn(box, this.stayOn));
    if (blocked) {
      this.dir *= -1;
    } else {
      this.x = nx;
      this.y = ny;
    }
  }

  draw(r, ox, oy) {
    const bob = this.def.bob ? Math.round(Math.sin(this.time * 4) * 1.5) : 0;
    const img = this.used && this.def.usedSprite ? this.def.usedSprite : this.def.sprite;
    if (!img) return; // oggetto invisibile (es. punto di arrivo)
    const flipX = this.def.flip && this.speed && this.axis === 'x' && this.dir < 0;
    r.sprite(img, this.x + ox, this.y + oy + bob, { flipX });
  }
}
