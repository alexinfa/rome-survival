/**
 * Navigatore sul telefono (in alto a destra della scena di gioco): indica la
 * prossima manovra (svolta a destra/sinistra, dritto, inversione, arrivo)
 * con la distanza in metri, e sotto una mini-mappa con il percorso.
 * Usa le distanze del Navigator (strada più breve, sensi unici rispettati,
 * blocchi scoperti esclusi).
 *
 * VALORI PROVVISORI: metri per casella, dimensioni e colori del telefono.
 */
import { PAL } from '../config.js';
import { makeCanvas, pixelSprite } from '../engine/sprite.js';

export const PHONE = {
  w: 52, h: 80,           // telefono intero
  screen: { x: 2, y: 6, w: 48, h: 67 },
  header: 16,             // fascia in alto con la manovra
  scale: 2,               // pixel della mini-mappa per casella
  metersPerTile: 5,       // provvisorio: una casella = 5 m (strada a 2 corsie = 10 m)
};

const STEP = { up: [0, -1], right: [1, 0], down: [0, 1], left: [-1, 0] };
const ORDER = ['up', 'right', 'down', 'left']; // in senso orario

/** Manovra per passare dal verso `from` al verso `to`. */
function turnOf(from, to) {
  const d = (ORDER.indexOf(to) - ORDER.indexOf(from) + 4) % 4;
  return ['straight', 'right', 'uturn', 'left'][d];
}

const w = { w: PAL.white };
const ICONS = {
  straight: pixelSprite([
    '....w....',
    '...www...',
    '..wwwww..',
    '.ww.w.ww.',
    '....w....',
    '....w....',
    '....w....',
    '....w....',
    '....w....',
  ], w),
  right: pixelSprite([
    '.....w...',
    '.....ww..',
    '.wwwwwww.',
    '.w...ww..',
    '.w...w...',
    '.w.......',
    '.w.......',
    '.w.......',
    '.w.......',
  ], w),
  left: pixelSprite([
    '...w.....',
    '..ww.....',
    '.wwwwwww.',
    '..ww...w.',
    '...w...w.',
    '.......w.',
    '.......w.',
    '.......w.',
    '.......w.',
  ], w),
  // inversione (si tiene la destra: si gira a sinistra e si torna indietro)
  uturn: pixelSprite([
    '...wwww..',
    '..w....w.',
    '..w....w.',
    '..w....w.',
    '..w....w.',
    '.www...w.',
    '..w....w.',
    '.......w.',
    '.......w.',
  ], w),
  arrive: pixelSprite([
    '.w.......',
    '.wwwww...',
    '.wwwwww..',
    '.wwwww...',
    '.w.......',
    '.w.......',
    '.w.......',
    '.w.......',
    'www......',
  ], w),
};

export class PhoneNav {
  constructor(map, navigator, { passable }) {
    this.map = map;
    this.nav = navigator;
    const s = PHONE.scale;
    const pass = new Set(passable);
    // mini-mappa fissa: strade chiare, palazzi scuri
    this.mini = makeCanvas(map.width * s, map.height * s, (ctx) => {
      for (let ty = 0; ty < map.height; ty++) {
        for (let tx = 0; tx < map.width; tx++) {
          const name = map.get(tx, ty);
          const road = pass.has(name) || navigator.unknown.has(name);
          ctx.fillStyle = road ? PAL.lightGray : name === 'office' ? PAL.sandDark : PAL.darkGray;
          ctx.fillRect(tx * s, ty * s, s, s);
        }
      }
    });
    this.body = makeCanvas(PHONE.w, PHONE.h, (ctx) => {
      ctx.fillStyle = PAL.black;
      ctx.fillRect(1, 0, PHONE.w - 2, PHONE.h);
      ctx.fillRect(0, 1, PHONE.w, PHONE.h - 2); // angoli arrotondati
      ctx.fillStyle = PAL.darkGray;
      ctx.fillRect(PHONE.w / 2 - 5, 2, 10, 1);              // altoparlante
      ctx.fillRect(PHONE.w / 2 - 2, PHONE.h - 4, 4, 2);     // tasto
    });
  }

  /** Celle del percorso a partire dalla cella (cx, cy): [{ cx, cy, dir }]. */
  route(cx, cy, max = 80) {
    const n = this.nav.cell;
    const out = [];
    for (let i = 0; i < max; i++) {
      const dir = this.nav.direction(cx * n, cy * n);
      out.push({ cx, cy, dir });
      if (!dir) break;
      cx += STEP[dir][0];
      cy += STEP[dir][1];
    }
    return out;
  }

  /** Prossima manovra: { kind, meters } (kind: straight/left/right/uturn/arrive). */
  maneuver(path, facing) {
    const cellMeters = this.nav.cell * PHONE.metersPerTile;
    const first = path[0].dir;
    if (!first) return { kind: 'arrive', meters: 0 };
    const now = turnOf(facing, first);
    if (now !== 'straight') return { kind: now, meters: 0 }; // da fare subito
    for (let i = 1; i < path.length; i++) {
      const dir = path[i].dir;
      if (!dir) return { kind: 'arrive', meters: i * cellMeters };
      if (dir !== first) return { kind: turnOf(first, dir), meters: i * cellMeters };
    }
    return { kind: 'straight', meters: (path.length - 1) * cellMeters };
  }

  /**
   * Disegna il telefono con l'angolo in alto a sinistra in (x, y).
   * `player`: posizione in pixel del centro e verso ({ px, py, facing }).
   */
  draw(r, x, y, { px, py, facing }, tileSize, time) {
    const s = PHONE.scale;
    const n = this.nav.cell;
    const cs = tileSize * n; // lato di una cella in pixel del mondo
    const cx = Math.floor(px / cs);
    const cy = Math.floor(py / cs);
    const path = this.route(cx, cy);
    const { kind, meters } = this.maneuver(path, facing);

    r.sprite(this.body, x, y);
    const sx = x + PHONE.screen.x;
    const sy = y + PHONE.screen.y;
    const sw = PHONE.screen.w;
    const sh = PHONE.screen.h;

    // fascia della manovra
    r.rect(sx, sy, sw, PHONE.header, PAL.blue);
    r.sprite(ICONS[kind], sx + 4, sy + 4);
    const label = kind === 'arrive' && meters === 0 ? 'ARRIVO' : meters === 0 ? 'ORA' : `${meters} M`;
    r.text(label, sx + sw - 3, sy + 6, { align: 'right' });

    // mini-mappa centrata sul giocatore
    const my = sy + PHONE.header;
    const mh = sh - PHONE.header;
    const ox = Math.round(sx + sw / 2 - (px / tileSize) * s); // mondo (caselle) -> schermo
    const oy = Math.round(my + mh / 2 - (py / tileSize) * s);
    r.clip(sx, my, sw, mh, () => {
      r.sprite(this.mini, ox, oy);
      for (const key of this.nav.blocked) {
        const [bx, by] = key.split(',').map(Number);
        r.rect(ox + bx * s, oy + by * s, s, s, PAL.red);
      }
      // percorso: linea tra i centri delle celle
      const mid = (c) => c * n * s + (n * s) / 2 - 1;
      let ax = Math.round(ox + (px / tileSize) * s) - 1;
      let ay = Math.round(oy + (py / tileSize) * s) - 1;
      for (let i = 1; i < path.length; i++) {
        const bx = ox + mid(path[i].cx);
        const by = oy + mid(path[i].cy);
        r.rect(Math.min(ax, bx), Math.min(ay, by), Math.abs(bx - ax) + 2, Math.abs(by - ay) + 2, PAL.lightBlue);
        ax = bx;
        ay = by;
      }
      // arrivo
      const { cx: gx, cy: gy } = this.nav.goal;
      r.rect(ox + gx * n * s, oy + gy * n * s, n * s, n * s, PAL.black);
      r.rect(ox + gx * n * s + 1, oy + gy * n * s + 1, n * s - 2, n * s - 2, PAL.yellow);
      // Ennio: punto giallo che lampeggia
      if (Math.floor(time * 4) % 2 === 0) {
        r.rect(Math.round(ox + (px / tileSize) * s) - 2, Math.round(oy + (py / tileSize) * s) - 2, 4, 4, PAL.black);
        r.rect(Math.round(ox + (px / tileSize) * s) - 1, Math.round(oy + (py / tileSize) * s) - 1, 2, 2, PAL.yellow);
      }
    });
  }
}
