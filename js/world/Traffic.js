import { CONFIG } from '../config.js';
import { overlaps } from '../engine/math.js';

const T = CONFIG.TILE;

/*
 * Traffico su strade larghe 2 caselle. La mappa si legge a "celle" di 2x2
 * caselle: una cella è strada se tutte e 4 le caselle sono percorribili.
 * Si guida a destra:
 *   verso est   -> corsia bassa      verso ovest -> corsia alta
 *   verso nord  -> corsia destra     verso sud   -> corsia sinistra
 */

export const DIRS = {
  right: { dx: 1, dy: 0, axis: 'h', back: 'left' },
  left: { dx: -1, dy: 0, axis: 'h', back: 'right' },
  down: { dx: 0, dy: 1, axis: 'v', back: 'up' },
  up: { dx: 0, dy: -1, axis: 'v', back: 'down' },
};

/** Casella in cui si entra nella cella (cx, cy) andando in direzione `dir`. */
function entryTile(cx, cy, dir) {
  switch (dir) {
    case 'right': return { tx: 2 * cx, ty: 2 * cy + 1 };
    case 'left': return { tx: 2 * cx + 1, ty: 2 * cy };
    case 'up': return { tx: 2 * cx + 1, ty: 2 * cy + 1 };
    default: return { tx: 2 * cx, ty: 2 * cy }; // down
  }
}

/** Casella da cui si esce dalla cella (cx, cy) andando in direzione `dir`. */
function exitTile(cx, cy, dir) {
  switch (dir) {
    case 'right': return { tx: 2 * cx + 1, ty: 2 * cy + 1 };
    case 'left': return { tx: 2 * cx, ty: 2 * cy };
    case 'up': return { tx: 2 * cx + 1, ty: 2 * cy };
    default: return { tx: 2 * cx, ty: 2 * cy + 1 }; // down
  }
}

export const cellOf = (px, py) => ({ cx: Math.floor(px / (2 * T)), cy: Math.floor(py / (2 * T)) });

/**
 * Sensi unici del livello: `[{ cells: [[cx, cy], ...], dir }]` diventa una
 * mappa "cx,cy" -> direzione consentita.
 */
export function oneWayMap(list = []) {
  const m = new Map();
  for (const { cells, dir } of list) {
    if (!DIRS[dir]) throw new Error(`Senso unico con direzione sconosciuta '${dir}'`);
    for (const [cx, cy] of cells) m.set(`${cx},${cy}`, dir);
  }
  return m;
}

/** Si può andare dalla cella (cx, cy) alla vicina in direzione `dir`, rispettando i sensi unici? */
export function oneWayAllows(oneWay, cx, cy, dir) {
  const { dx, dy, back } = DIRS[dir];
  const into = oneWay.get(`${cx + dx},${cy + dy}`);
  if (into && into !== dir) return false;          // si entra contromano
  if (oneWay.get(`${cx},${cy}`) === back) return false; // si torna indietro in un senso unico
  return true;
}

/**
 * Tratti dritti a due corsie, dove si deve tenere la destra: celle di strada
 * con strade vicine su un solo asse (niente incroci né curve), esclusi i
 * sensi unici. Risultato: mappa "cx,cy" -> asse ('h' o 'v').
 */
export function laneAxes(grid, oneWay = new Map()) {
  const m = new Map();
  for (let cy = 0; 2 * cy < grid.map.height; cy++) {
    for (let cx = 0; 2 * cx < grid.map.width; cx++) {
      if (!grid.isRoad(cx, cy) || oneWay.has(`${cx},${cy}`)) continue;
      const h = grid.isRoad(cx - 1, cy) || grid.isRoad(cx + 1, cy);
      const v = grid.isRoad(cx, cy - 1) || grid.isRoad(cx, cy + 1);
      if (h !== v) m.set(`${cx},${cy}`, h ? 'h' : 'v');
    }
  }
  return m;
}

/**
 * Il movimento (dx, dy) del riquadro `box` di un veicolo è contromano?
 * Solo se il veicolo sta tutto nella corsia opposta: invadere in parte
 * l'altra corsia (per scansare una buca) è permesso. Conta la cella in cui
 * sta il centro del riquadro.
 */
export function againstLane(lanes, box, dx, dy) {
  const S = 2 * T;
  const cx = Math.floor((box.x + box.w / 2) / S);
  const cy = Math.floor((box.y + box.h / 2) / S);
  const axis = lanes.get(`${cx},${cy}`);
  if (!axis) return false;
  if (axis === 'h' && dx) {
    const line = cy * S + T; // sopra: corsia verso ovest, sotto: verso est
    return dx > 0 ? box.y + box.h <= line : box.y >= line;
  }
  if (axis === 'v' && dy) {
    const line = cx * S + T; // a sinistra: corsia verso sud, a destra: verso nord
    return dy < 0 ? box.x + box.w <= line : box.x >= line;
  }
  return false;
}

/**
 * Il movimento laterale (dx, dy) del riquadro `box` scavalca una striscia
 * continua? `solid` = celle "cx,cy" con la striscia continua, `lanes` = asse
 * dei tratti dritti. Conta la cella in cui sta il centro del riquadro.
 */
export function crossesSolidLine(solid, lanes, box, dx, dy) {
  if (!solid.size) return false;
  const S = 2 * T;
  const cx = Math.floor((box.x + box.w / 2) / S);
  const cy = Math.floor((box.y + box.h / 2) / S);
  const key = `${cx},${cy}`;
  if (!solid.has(key)) return false;
  const axis = lanes.get(key);
  if (axis === 'h' && dy) {
    const line = cy * S + T;
    const edge = dy > 0 ? box.y + box.h : box.y; // bordo che avanza
    return dy > 0 ? edge > line && edge - dy <= line : edge < line && edge - dy >= line;
  }
  if (axis === 'v' && dx) {
    const line = cx * S + T;
    const edge = dx > 0 ? box.x + box.w : box.x;
    return dx > 0 ? edge > line && edge - dx <= line : edge < line && edge - dx >= line;
  }
  return false;
}

/** Strade percorribili dalle macchine, lette a celle di 2x2 caselle. */
export class RoadGrid {
  constructor(map, drivable, oneWay = new Map()) {
    this.map = map;
    this.drivable = new Set(drivable);
    this.oneWay = oneWay;
  }

  isRoad(cx, cy) {
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      if (!this.drivable.has(this.map.get(2 * cx + dx, 2 * cy + dy))) return false;
    }
    return true;
  }

  exits(cx, cy) {
    return Object.keys(DIRS).filter((d) => this.isRoad(cx + DIRS[d].dx, cy + DIRS[d].dy)
      && oneWayAllows(this.oneWay, cx, cy, d));
  }
}

/**
 * Semaforo su un incrocio (una cella). Le due direzioni si alternano:
 * orizzontale verde -> giallo -> verticale verde -> giallo -> ...
 */
export class TrafficLight {
  constructor(cx, cy, { green, yellow, offset = 0 }) {
    this.cx = cx;
    this.cy = cy;
    this.green = green;
    this.yellow = yellow;
    this.offset = offset;
  }

  /** 'green' | 'yellow' | 'red' per l'asse 'h' (est-ovest) o 'v' (nord-sud). */
  state(axis, time) {
    const { green: g, yellow: y } = this;
    const t = (time + this.offset) % (2 * (g + y));
    const hState = t < g ? 'green' : t < g + y ? 'yellow' : 'red';
    const vState = t < g + y ? 'red' : t < 2 * g + y ? 'green' : 'yellow';
    return axis === 'h' ? hState : vState;
  }
}

/** Macchina del traffico: tiene la destra, gira a caso agli incroci, si ferma al rosso e in coda. */
export class TrafficCar {
  constructor(grid, cx, cy, { speed, look, rand }) {
    this.grid = grid;
    this.speed = speed;
    this.look = look;
    this.rand = rand;
    this.hitbox = { ox: 2, oy: 2, w: 12, h: 12 };
    this.waiting = 0;    // secondi fermo dietro ad altre macchine
    this.ghost = 0;      // secondi in cui ignora le altre macchine (sblocca gli ingorghi)

    const exits = grid.exits(cx, cy);
    this.heading = exits[Math.floor(rand() * exits.length)] ?? 'right';
    const start = entryTile(cx, cy, this.heading);
    this.x = start.tx * T;
    this.y = start.ty * T;
    this.cell = { cx, cy };
    this.facing = this.heading;
    this.route = [];
    this.planCell();
  }

  box(x = this.x, y = this.y) {
    const { ox, oy, w, h } = this.hitbox;
    return { x: x + ox, y: y + oy, w, h };
  }

  /** Arrivati in una cella: sceglie l'uscita e prepara le caselle da percorrere. */
  planCell() {
    const { cx, cy } = this.cell;
    const exits = this.grid.exits(cx, cy);
    const ahead = exits.filter((d) => d !== DIRS[this.heading].back);
    const choices = ahead.length ? ahead : exits;
    const out = choices[Math.floor(this.rand() * choices.length)] ?? DIRS[this.heading].back;

    // dentro la cella: prima lungo la direzione d'arrivo, poi di traverso
    const here = { tx: Math.round(this.x / T), ty: Math.round(this.y / T) };
    const exit = exitTile(cx, cy, out);
    const path = [];
    let { tx, ty } = here;
    const alongX = DIRS[this.heading].axis === 'h';
    const stepTo = (axis) => {
      while (axis === 'x' ? tx !== exit.tx : ty !== exit.ty) {
        if (axis === 'x') tx += Math.sign(exit.tx - tx);
        else ty += Math.sign(exit.ty - ty);
        path.push({ tx, ty });
      }
    };
    stepTo(alongX ? 'x' : 'y');
    stepTo(alongX ? 'y' : 'x');
    const next = { cx: cx + DIRS[out].dx, cy: cy + DIRS[out].dy };
    path.push({ ...entryTile(next.cx, next.cy, out), enter: next, dir: out });
    this.route = path;
  }

  update(dt, scene) {
    if (this.ghost > 0) this.ghost -= dt;
    const target = this.route[0];
    if (!target) return;
    const tx = target.tx * T;
    const ty = target.ty * T;
    const dx = Math.sign(tx - this.x);
    const dy = Math.sign(ty - this.y);
    this.facing = dx > 0 ? 'right' : dx < 0 ? 'left' : dy > 0 ? 'down' : dy < 0 ? 'up' : this.facing;

    // Semaforo: si entra in un incrocio solo col verde.
    if (target.enter) {
      const light = scene.lightAt(target.enter.cx, target.enter.cy);
      if (light && light.state(DIRS[target.dir].axis, scene.time) !== 'green' && this.atStopLine(target)) {
        return;
      }
    }

    // Davanti c'è qualcuno? Si fa la coda.
    const look = 10;
    const sensor = this.box(this.x + dx * look, this.y + dy * look);
    if (overlaps(sensor, scene.player.box())) return;
    if (this.ghost <= 0) {
      const blocker = scene.traffic.find((c) => c !== this && c.ghost <= 0 && overlaps(sensor, c.box()));
      if (blocker) {
        this.waiting += dt;
        if (this.waiting > 3) this.ghost = 1.5; // ingorgo: passa oltre
        return;
      }
    }
    this.waiting = 0;

    const step = this.speed * dt;
    const remaining = Math.abs(tx - this.x) + Math.abs(ty - this.y);
    if (remaining <= step) {
      this.x = tx;
      this.y = ty;
      this.route.shift();
      if (target.enter) {
        this.cell = target.enter;
        this.heading = target.dir;
        this.planCell();
      }
    } else {
      this.x += dx * step;
      this.y += dy * step;
    }
  }

  /** Vero se la macchina è ancora prima dell'incrocio (non ci è già dentro). */
  atStopLine(target) {
    const d = Math.abs(target.tx * T - this.x) + Math.abs(target.ty * T - this.y);
    return d >= T - 1;
  }
}
