/**
 * Navigatore: conosce la strada più breve (in caselle) da ogni punto della
 * mappa fino all'arrivo e indica la direzione da prendere.
 *
 * Calcola le distanze con una visita in ampiezza partendo dall'arrivo, sulle
 * caselle percorribili. Le caselle dei tipi in `unknown` (es. manifestazione,
 * lavori in corso) le considera libere finché non vengono "scoperte" con
 * discoverNear(): ogni blocco (gruppo di caselle uguali vicine) si scopre per
 * conto suo; allora lo esclude e ricalcola.
 *
 * Con `cell: 2` (strade larghe 2 caselle) ragiona a celle di 2x2 caselle:
 * la freccia indica dove andare dal tratto di strada in cui ci si trova,
 * qualunque sia la corsia. Una cella è percorribile se lo sono tutte e 4.
 *
 * `oneWay` (mappa "cx,cy" -> direzione, a celle) sono i sensi unici: il
 * navigatore non manda mai contromano. Le ZTL invece non le conosce.
 */
import { oneWayAllows } from './Traffic.js';

// [nome, dx, dy, direzione opposta]
const DIRS = [
  ['up', 0, -1, 'down'],
  ['down', 0, 1, 'up'],
  ['left', -1, 0, 'right'],
  ['right', 1, 0, 'left'],
];

export class Navigator {
  constructor(map, goal, { passable, unknown = [], cell = 1, oneWay = new Map() }) {
    this.map = map;
    this.oneWay = oneWay;
    this.cell = cell;
    this.width = Math.ceil(map.width / cell);
    this.height = Math.ceil(map.height / cell);
    this.goal = { cx: Math.floor(goal.tx / cell), cy: Math.floor(goal.ty / cell) };
    this.passable = new Set(passable);
    this.unknown = new Set(unknown);
    this.blocked = new Set(); // caselle scoperte come bloccate ("x,y")
    this.recompute();
  }

  canPass(tx, ty) {
    const name = this.map.get(tx, ty);
    if (name === null) return false;
    if (this.unknown.has(name)) return !this.blocked.has(`${tx},${ty}`);
    return this.passable.has(name);
  }

  /** Cella percorribile: tutte le sue caselle lo sono. */
  canPassCell(cx, cy) {
    if (cx < 0 || cy < 0 || cx >= this.width || cy >= this.height) return false;
    const n = this.cell;
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        if (!this.canPass(cx * n + x, cy * n + y)) return false;
      }
    }
    return true;
  }

  recompute() {
    const { width, height } = this;
    this.dist = new Array(width * height).fill(Infinity);
    const { cx: tx, cy: ty } = this.goal;
    this.dist[ty * width + tx] = 0;
    const queue = [[tx, ty]];
    for (let i = 0; i < queue.length; i++) {
      const [x, y] = queue[i];
      const d = this.dist[y * width + x] + 1;
      for (const [, dx, dy, back] of DIRS) {
        const nx = x + dx;
        const ny = y + dy;
        if (!this.canPassCell(nx, ny)) continue;
        // il movimento vero va dalla vicina verso questa cella
        if (!oneWayAllows(this.oneWay, nx, ny, back)) continue;
        const k = ny * width + nx;
        if (d < this.dist[k]) {
          this.dist[k] = d;
          queue.push([nx, ny]);
        }
      }
    }
  }

  /** Distanza (in celle) dall'arrivo della cella (cx, cy). */
  cellDistance(cx, cy) {
    if (cx < 0 || cy < 0 || cx >= this.width || cy >= this.height) return Infinity;
    return this.dist[cy * this.width + cx];
  }

  /** Distanza dall'arrivo della casella (tx, ty), misurata a celle. */
  distance(tx, ty) {
    return this.cellDistance(Math.floor(tx / this.cell), Math.floor(ty / this.cell));
  }

  /**
   * Scopre i blocchi entro `reach` caselle da (tx, ty) e ricalcola.
   * Ritorna i tipi dei blocchi appena scoperti (es. ['works']).
   */
  discoverNear(tx, ty, reach) {
    const found = [];
    for (let y = ty - reach; y <= ty + reach; y++) {
      for (let x = tx - reach; x <= tx + reach; x++) {
        const name = this.map.get(x, y);
        if (!this.unknown.has(name) || this.blocked.has(`${x},${y}`)) continue;
        this.blockGroup(x, y, name);
        found.push(name);
      }
    }
    if (found.length) this.recompute();
    return found;
  }

  /** Segna come bloccato tutto il gruppo di caselle `name` collegate a (x, y). */
  blockGroup(x, y, name) {
    const stack = [[x, y]];
    while (stack.length) {
      const [cx, cy] = stack.pop();
      const key = `${cx},${cy}`;
      if (this.blocked.has(key) || this.map.get(cx, cy) !== name) continue;
      this.blocked.add(key);
      for (const [, dx, dy] of DIRS) stack.push([cx + dx, cy + dy]);
    }
  }

  /** Direzione ('up' | 'down' | 'left' | 'right') verso l'arrivo dalla casella data, o null. */
  direction(tx, ty) {
    const cx = Math.floor(tx / this.cell);
    const cy = Math.floor(ty / this.cell);
    let best = null;
    let bestDist = this.cellDistance(cx, cy);
    for (const [name, dx, dy] of DIRS) {
      if (!oneWayAllows(this.oneWay, cx, cy, name)) continue;
      const d = this.cellDistance(cx + dx, cy + dy);
      if (d < bestDist) {
        best = name;
        bestDist = d;
      }
    }
    return best;
  }
}
