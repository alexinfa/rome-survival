import { CONFIG } from '../config.js';
import { TILE_TYPES } from './tiles.js';

const T = CONFIG.TILE;

/**
 * Mappa a caselle costruita dalle righe di testo del livello.
 * I caratteri della legenda diventano caselle; i "marker" (giocatore,
 * oggetti, ostacoli) diventano punti di spawn. Sotto un marker viene messa
 * la casella calpestabile più frequente tra le 4 vicine (così un motorino
 * sta sulla strada e una buca sul marciapiede); se non ce n'è, `baseTile`.
 */
export class TileMap {
  constructor(rows, { legend, markers, baseTile }) {
    this.height = rows.length;
    this.width = Math.max(...rows.map((r) => r.length));
    this.tiles = [];
    this.spawns = [];

    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        const ch = rows[y][x] ?? ' ';
        if (legend[ch]) {
          this.tiles.push(legend[ch]);
          continue;
        }
        const marker = markers[ch];
        if (marker) {
          const spawn = typeof marker === 'string' ? { kind: marker } : { ...marker };
          this.spawns.push({ ...spawn, tx: x, ty: y });
        } else {
          console.warn(`TileMap: carattere sconosciuto '${ch}' in (${x}, ${y})`);
        }
        this.tiles.push(null); // decisa sotto, guardando le caselle vicine
      }
    }

    for (const name of new Set(this.tiles)) {
      if (name !== null && !TILE_TYPES[name]) {
        throw new Error(`TileMap: tipo di casella sconosciuto '${name}'`);
      }
    }

    const original = [...this.tiles];
    this.tiles = original.map((name, i) =>
      name ?? this.guessTile(original, i % this.width, Math.floor(i / this.width), baseTile));
  }

  guessTile(tiles, x, y, fallback) {
    const counts = new Map();
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= this.width || ny >= this.height) continue;
      const name = tiles[ny * this.width + nx];
      if (name && !TILE_TYPES[name].solid) counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    let best = fallback;
    let bestCount = 0;
    for (const [name, n] of counts) {
      if (n > bestCount) {
        best = name;
        bestCount = n;
      }
    }
    return best;
  }

  get pixelWidth() { return this.width * T; }
  get pixelHeight() { return this.height * T; }

  get(tx, ty) {
    if (tx < 0 || ty < 0 || tx >= this.width || ty >= this.height) return null;
    return this.tiles[ty * this.width + tx];
  }

  set(tx, ty, name) {
    if (this.get(tx, ty) !== null) this.tiles[ty * this.width + tx] = name;
  }

  /** Sostituisce tutte le caselle `from` con `to`. Ritorna quante ne ha cambiate. */
  replaceTiles(from, to) {
    let count = 0;
    this.tiles = this.tiles.map((t) => (t === from ? (count++, to) : t));
    return count;
  }

  isSolid(tx, ty) {
    const name = this.get(tx, ty);
    return name === null || TILE_TYPES[name].solid;
  }

  /** Chiama fn(tx, ty) per ogni casella toccata dal rettangolo; si ferma se fn ritorna true. */
  someTile(box, fn) {
    const x0 = Math.floor(box.x / T);
    const y0 = Math.floor(box.y / T);
    const x1 = Math.floor((box.x + box.w - 0.001) / T);
    const y1 = Math.floor((box.y + box.h - 0.001) / T);
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        if (fn(tx, ty)) return true;
      }
    }
    return false;
  }

  /** true se il rettangolo {x,y,w,h} (in pixel) tocca una casella solida. */
  collides(box) {
    return this.someTile(box, (tx, ty) => this.isSolid(tx, ty));
  }

  /** true se tutte le caselle toccate dal rettangolo sono tra quelle indicate. */
  onlyOn(box, names) {
    return !this.someTile(box, (tx, ty) => !names.has(this.get(tx, ty)));
  }

  /** Disegna solo le caselle visibili. (camX, camY) = angolo della vista nel mondo. */
  draw(r, camX, camY, ox, oy, viewW, viewH, time) {
    const tx0 = Math.max(0, Math.floor(camX / T));
    const ty0 = Math.max(0, Math.floor(camY / T));
    const tx1 = Math.min(this.width - 1, Math.floor((camX + viewW - 1) / T));
    const ty1 = Math.min(this.height - 1, Math.floor((camY + viewH - 1) / T));

    for (let ty = ty0; ty <= ty1; ty++) {
      for (let tx = tx0; tx <= tx1; tx++) {
        const def = TILE_TYPES[this.get(tx, ty)];
        const img = def.pick?.(this, tx, ty, time)
          ?? (def.frames ? def.frames[Math.floor(time * 2) % def.frames.length] : def.sprite);
        r.sprite(img, ox + tx * T, oy + ty * T);
      }
    }
  }
}
