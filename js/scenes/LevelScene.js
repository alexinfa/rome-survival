import { CONFIG, VIEW, PAL } from '../config.js';
import { clamp, overlaps } from '../engine/math.js';
import { SFX, toggleMute } from '../engine/audio.js';
import { Music } from '../engine/music.js';
import { SONGS } from '../music/index.js';
import { textWidth } from '../engine/font.js';
import { SPRITES, buildingBusyRects } from '../gfx/sprites.js';
import { TileMap } from '../world/TileMap.js';
import { DEFAULT_LEGEND, TILE_TYPES } from '../world/tiles.js';
import { ENTITY_TYPES, DEFAULT_MARKERS, VEHICLES } from '../world/entityTypes.js';
import { Navigator } from '../world/Navigator.js';
import { PhoneNav, PHONE } from '../world/PhoneNav.js';
import {
  RoadGrid, TrafficCar, TrafficLight, DIRS, cellOf, oneWayMap, laneAxes, againstLane, crossesSolidLine,
} from '../world/Traffic.js';
import { Player } from '../entities/Player.js';
import { Entity } from '../entities/Entity.js';
import { createMission } from '../missions/missions.js';
import { LEVELS } from '../levels/index.js';

const T = CONFIG.TILE;
const HOLE_TRIANGLE_SIZE = { w: 11, h: 10 }; // triangolo di pericolo (js/gfx/sprites.js)

/** '08:40' -> minuti dalla mezzanotte */
const parseTime = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};
/** Generatore pseudo-casuale con seme: il traffico parte sempre uguale. */
function seededRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const formatTime = (minutes) => {
  const m = Math.floor(minutes);
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};

// Riga (dall'alto della lanterna) e colore dell'alone di ogni luce del semaforo.
const LIGHT_GLOW = { red: [4, PAL.red], yellow: [9, PAL.yellow], green: [14, PAL.lightGreen] };

export class LevelScene {
  constructor(game, index) {
    this.game = game;
    this.index = index;
    this.data = LEVELS[index];
    const d = this.data;

    this.map = new TileMap(d.map, {
      legend: { ...DEFAULT_LEGEND, ...d.legend },
      markers: { ...DEFAULT_MARKERS, ...d.markers },
      baseTile: d.baseTile ?? 'grass',
    });

    // Crea giocatore, oggetti e ostacoli dai marker della mappa.
    this.player = null;
    this.entities = [];
    this.totals = {}; // quanti oggetti di ogni tipo ci sono nel livello
    const carSpawns = [];
    const lightSpawns = [];
    for (const { kind, tx, ty, ...opts } of this.map.spawns) {
      if (kind === 'trafficCar') {
        carSpawns.push(cellOf(tx * T, ty * T));
        continue;
      }
      if (kind === 'trafficLight') {
        lightSpawns.push(cellOf(tx * T, ty * T));
        continue;
      }
      if (kind === 'player') {
        const vehicle = d.player?.vehicle ? VEHICLES[d.player.vehicle] : null;
        if (d.player?.vehicle && !vehicle) {
          throw new Error(`Livello '${d.name}': veicolo sconosciuto '${d.player.vehicle}'`);
        }
        this.player = new Player(tx * T, ty * T, { ...vehicle, ...d.player });
        continue;
      }
      const def = ENTITY_TYPES[kind];
      if (!def) throw new Error(`Livello '${d.name}': oggetto sconosciuto '${kind}'`);
      const entity = new Entity(kind, def, tx * T, ty * T, {
        speedScale: d.speedScale ?? 1,
        ...opts,
      });
      this.entities.push(entity);
      this.totals[kind] = (this.totals[kind] ?? 0) + 1;
    }
    if (!this.player) throw new Error(`Livello '${d.name}': manca la partenza 'P'`);

    // Caselle su cui il giocatore può stare (es. l'auto solo sulle strade).
    this.drivable = d.drivable ? new Set(d.drivable) : null;

    // Sensi unici e ZTL (a celle di 2x2 caselle).
    this.oneWay = oneWayMap(d.oneWay);
    this.oneWayStreets = (d.oneWay ?? []).map(({ cells, dir }) => ({ cells, dir }));
    // armed: la multa del varco scatta una volta per passaggio (si riarma allontanandosi)
    this.ztlStreets = (d.ztl ?? []).map(({ cells }) => ({
      cells, keys: new Set(cells.map(([cx, cy]) => `${cx},${cy}`)), armed: true,
    }));
    this.ztl = new Set(this.ztlStreets.flatMap(({ keys }) => [...keys]));
    // niente mezzeria nei sensi unici
    this.map.noDivider = new Set();
    for (const key of this.oneWay.keys()) {
      const [cx, cy] = key.split(',').map(Number);
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) this.map.noDivider.add(`${2 * cx + dx},${2 * cy + dy}`);
    }
    this.wrongWay = 0; // >0: ha appena provato a entrare contromano

    // Traffico e semafori (strade larghe 2 caselle).
    const traffic = { speed: 40, seed: 1, green: 4, yellow: 1, ...d.traffic };
    const grid = new RoadGrid(this.map, traffic.drivable ?? ['road', 'crosswalk'], this.oneWay);
    const rand = seededRandom(traffic.seed);
    this.traffic = carSpawns.map(({ cx, cy }, i) => new TrafficCar(grid, cx, cy, {
      speed: traffic.speed,
      look: SPRITES.trafficCars[i % SPRITES.trafficCars.length],
      rand,
    }));
    // Corsie: nei tratti dritti si tiene la destra (solo se il livello lo chiede).
    const straight = laneAxes(grid, this.oneWay);
    // Buche: nel tratto di strada (2x2) con una buca si può passare tutti nella
    // corsia opposta per scansarla (triangolo di pericolo accanto alla buca);
    // fuori di lì è contromano.
    this.holeCells = new Map(); // "cx,cy" -> { cx, cy, axis, hole }
    for (const e of this.entities) {
      if (!e.def.stall) continue;
      const { cx, cy } = cellOf(e.x + T / 2, e.y + T / 2);
      const axis = straight.get(`${cx},${cy}`);
      if (axis) this.holeCells.set(`${cx},${cy}`, { cx, cy, axis, hole: e });
    }
    this.lanes = d.keepRight
      ? new Map([...straight].filter(([key]) => !this.holeCells.has(key)))
      : new Map();
    // Striscia continua (non si scavalca); altrove la mezzeria è tratteggiata.
    this.solidLine = new Set((d.solidLine ?? []).map(([cx, cy]) => `${cx},${cy}`));
    this.checkDeadEnds(straight);
    this.map.solidDivider = new Set();
    for (const key of this.solidLine) {
      if (!straight.has(key)) throw new Error(`Livello '${d.name}': striscia continua fuori da un tratto dritto a due corsie (${key})`);
      const [cx, cy] = key.split(',').map(Number);
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) this.map.solidDivider.add(`${2 * cx + dx},${2 * cy + dy}`);
    }
    this.laneAxisOf = straight;
    this.lights = lightSpawns.map(({ cx, cy }, i) => new TrafficLight(cx, cy, {
      green: traffic.green, yellow: traffic.yellow, offset: i * 1.7,
    }));
    this.lightByCell = new Map(this.lights.map((l) => [`${l.cx},${l.cy}`, l]));
    this.holeSigns = d.keepRight ? this.placeHoleSigns() : [];
    this.playerCell = cellOf(this.player.x + T / 2, this.player.y + T / 2);
    this.stall = 0;      // secondi in cui Ennio resta fermo (buca)
    this.inHole = null;  // buca su cui si trova (scatta una volta sola per passaggio)
    this.popup = null;   // riquadro della multa: { time, lines }
    this.song = d.music ? SONGS[d.music] : null;
    if (d.music && !this.song) throw new Error(`Livello '${d.name}': musica sconosciuta '${d.music}'`);
    this.shop = null;    // locale davanti a cui si trova Ennio
    this.shopTime = 0;   // secondi di sosta
    this.wrongWayArmed = true; // multa per contromano: si riarma cambiando tratto di strada

    // Navigatore: sul telefono in alto a destra (prossima manovra e mini-mappa).
    this.navigator = null;
    this.phone = null;
    if (d.navigator) {
      const target = this.entities.find((e) => e.kind === d.navigator.target);
      if (!target) throw new Error(`Livello '${d.name}': il navigatore non trova '${d.navigator.target}'`);
      this.navigator = new Navigator(this.map, {
        tx: Math.round(target.x / T), ty: Math.round(target.y / T),
      }, {
        passable: d.drivable ?? Object.keys(TILE_TYPES).filter((n) => !TILE_TYPES[n].solid),
        unknown: d.navigator.unknown ?? [],
        cell: d.navigator.cell ?? 1,
        oneWay: this.oneWay,
      });
      this.phone = new PhoneNav(this.map, this.navigator, {
        passable: d.drivable ?? Object.keys(TILE_TYPES).filter((n) => !TILE_TYPES[n].solid),
      });
    }

    // Orologio: ora di arrivo con tolleranza di ritardo.
    this.clock = d.clock ? {
      start: parseTime(d.clock.start),
      deadline: parseTime(d.clock.deadline),
      grace: d.clock.grace ?? 0,
      // modalità facile: tempo più dilatato (clock.easy), difficile: clock normale
      secondsPerMinute: game.difficulty === 'easy'
        ? d.clock.easy?.secondsPerMinute ?? d.clock.secondsPerMinute * 1.5
        : d.clock.secondsPerMinute,
    } : null;
    this.resultLines = null; // righe della schermata finale
    this.failLines = null;
    this.resultImage = null; // immagine sotto le righe (es. la ramanzina del capo)
    this.failImage = null;
    this.failBanner = null;

    // I cuori si mostrano solo se nel livello c'è qualcosa che li toglie.
    this.showLives = this.entities.some((e) => e.def.hazard)
      || this.traffic.length > 0 || this.lights.length > 0 || this.ztl.size > 0;

    // Vite e punto di ripartenza (all'inizio = la partenza).
    this.lives = CONFIG.MAX_LIVES;
    this.invuln = 0;
    this.checkpoint = { x: this.player.x, y: this.player.y };
    this.belvedere = null; // belvedere su cui si trova il giocatore
    this.admire = 0;       // secondi passati fermo ad ammirare

    this.stats = { collected: {} };
    this.missions = d.missions.map(createMission);
    this.missionIndex = 0;
    this.currentMission?.start(this);

    this.time = 0;
    this.paused = false;
    this.banner = null;
    this.bannerQueue = [];
    this.ending = null; // 'win' | 'fail' mentre si chiude il livello
    this.endTimer = 0;
    this.cam = { x: 0, y: 0 };
    this.updateCamera();
  }

  /**
   * Vicoli ciechi: in un tratto dritto da cui non si va avanti (fine strada,
   * manifestazione, lavori) Ennio deve poter fare inversione, se no resta
   * bloccato (avanti non si passa, indietro è contromano). Lì la striscia
   * continua non vale (la si toglie, con un avviso in console); un senso unico
   * che finisce in un vicolo cieco è un errore del livello.
   */
  checkDeadEnds(straight) {
    const d = this.data;
    if (!d.keepRight && !this.oneWay.size) return;
    const drivable = new Set(d.drivable ?? Object.keys(TILE_TYPES).filter((n) => !TILE_TYPES[n].solid));
    const cellOk = (cx, cy) => [[0, 0], [1, 0], [0, 1], [1, 1]]
      .every(([dx, dy]) => drivable.has(this.map.get(2 * cx + dx, 2 * cy + dy)));
    for (const [key, axis] of straight) {
      const [cx, cy] = key.split(',').map(Number);
      if (!cellOk(cx, cy)) continue;
      for (const dir of axis === 'h' ? ['left', 'right'] : ['up', 'down']) {
        const oneWay = this.oneWay.get(key);
        if (oneWay && oneWay !== dir) continue;
        if (cellOk(cx + DIRS[dir].dx, cy + DIRS[dir].dy)) continue;
        if (oneWay) {
          throw new Error(`Livello '${d.name}': il senso unico (${key}) finisce in un vicolo cieco: Ennio resterebbe bloccato`);
        }
        if (this.solidLine.delete(key)) {
          console.warn(`Livello '${d.name}': tolta la striscia continua da (${key}), prima di un vicolo cieco (serve per fare inversione)`);
        }
      }
    }
  }

  get currentMission() {
    return this.missions[this.missionIndex] ?? null;
  }

  /** `dx`, `dy`: verso in cui si muove il giocatore (per i sensi unici). */
  collides(box, dx = 0, dy = 0) {
    if (this.map.collides(box)) return true;
    if (this.drivable !== null && !this.map.onlyOn(box, this.drivable)) return true;
    if ((dx || dy) && (this.againstOneWay(box, dx, dy)
      || againstLane(this.lanes, box, dx, dy))) {
      this.wrongWay = 0.1;
      return true;
    }
    if ((dx || dy) && crossesSolidLine(this.solidLine, this.laneAxisOf, box, dx, dy)) return true;
    return this.traffic.some((car) => overlaps(box, car.box()));
  }

  /** Il riquadro tocca un senso unico e il movimento va contromano? */
  againstOneWay(box, dx, dy) {
    if (!this.oneWay.size) return false;
    const S = 2 * T;
    for (let cy = Math.floor(box.y / S); cy <= Math.floor((box.y + box.h - 1) / S); cy++) {
      for (let cx = Math.floor(box.x / S); cx <= Math.floor((box.x + box.w - 1) / S); cx++) {
        const dir = this.oneWay.get(`${cx},${cy}`);
        if (!dir) continue;
        const d = DIRS[dir];
        if ((d.dx && Math.sign(dx) === -d.dx) || (d.dy && Math.sign(dy) === -d.dy)) return true;
      }
    }
    return false;
  }

  lightAt(cx, cy) {
    return this.lightByCell.get(`${cx},${cy}`) ?? null;
  }

  /** Minuti dalla mezzanotte segnati dall'orologio del livello. */
  get clockNow() {
    return this.clock.start + this.time / this.clock.secondsPerMinute;
  }

  /** Minuti interi di ritardo (0 = in orario). */
  get lateMinutes() {
    return Math.max(0, Math.floor(this.clockNow) - this.clock.deadline);
  }

  /**
   * Mostra un messaggio al centro; se ce n'è già uno, viene messo in coda.
   * `sound` suona quando il messaggio compare (null = nessun suono, perché
   * chi chiama ne ha già fatto partire uno).
   */
  showBanner(text, duration = 1.6, sound = SFX.notice) {
    this.bannerQueue.push({ text, time: duration, sound });
    if (!this.banner) this.nextBanner();
  }

  nextBanner() {
    this.banner = this.bannerQueue.shift() ?? null;
    this.banner?.sound?.();
  }

  // --- Update ------------------------------------------------------------

  update(dt) {
    const input = this.game.input;

    if (input.wasPressed('mute')) toggleMute();
    // Musica: si interrompe con imprevisti e avvisi (messaggi, multe, pausa)
    // e ricomincia dall'inizio quando sono finiti.
    Music.update(this.song, !this.paused && !this.popup && !this.banner && !this.ending);

    if (this.paused) {
      if (input.wasPressed('pause') || input.wasPressed('confirm')) this.paused = false;
      else if (input.wasPressed('quit')) this.game.goToTitle();
      return;
    }
    if (input.wasPressed('pause') && !this.ending) {
      this.paused = true;
      SFX.select();
      return;
    }
    if (CONFIG.DEBUG && input.wasPressed('debugSkip')) this.finishLevel();

    if (this.banner) {
      this.banner.time -= dt;
      if (this.banner.time <= 0) this.nextBanner();
    }

    // Riquadro della multa: il gioco (e l'orologio) si ferma finché è aperto.
    if (this.popup) {
      this.popup.time -= dt;
      if (this.popup.time <= 0) this.popup = null;
      return;
    }

    if (this.ending) {
      this.endTimer -= dt;
      if (this.endTimer > 0) return;
      if (this.ending === 'win') {
        this.game.completeLevel(this.index, { time: this.time, lines: this.resultLines, image: this.resultImage });
      } else {
        this.game.failLevel(this.index, this.failLines, this.failImage);
      }
      return;
    }

    this.time += dt;
    if (this.invuln > 0) this.invuln -= dt;
    if (this.stall > 0) {
      this.stall -= dt;
      this.player.moving = false;
      this.player.shake = Math.max(0, this.stall);
    } else {
      this.player.shake = 0;
      this.player.update(dt, this);
    }
    for (const car of this.traffic) car.update(dt, this);
    for (const e of this.entities) e.update(dt, this);
    this.checkPickups();
    this.checkHazards();
    this.checkPotholes();
    this.checkCrash();
    this.checkCells();
    this.checkWrongWay();
    if (this.ending || this.popup) return;
    this.checkBelvedere(dt);
    this.checkShops(dt);
    this.checkNavigator();
    this.updateMissions();
    if (!this.ending) this.checkClock();
    this.updateCamera();
  }

  /** Casella in cui si trova il centro del giocatore. */
  playerTile() {
    return {
      tx: Math.floor((this.player.x + T / 2) / T),
      ty: Math.floor((this.player.y + T / 2) / T),
    };
  }

  /** Il navigatore "scopre" i blocchi (manifestazione, lavori) quando ci si avvicina. */
  checkNavigator() {
    const nav = this.navigator;
    if (!nav || nav.unknown.size === 0) return;
    const cfg = this.data.navigator;
    const { tx, ty } = this.playerTile();
    for (const name of nav.discoverNear(tx, ty, cfg.discoverDistance ?? 2)) {
      const texts = Array.isArray(cfg.discoverText) ? cfg.discoverText : cfg.discoverText?.[name];
      const sound = SFX[cfg.discoverSound?.[name]] ?? SFX.notice;
      // il primo messaggio col suono del blocco, i seguenti col "bip" del navigatore
      [].concat(texts ?? []).forEach((text, i) => this.showBanner(text, 1.6, i === 0 ? sound : SFX.navigator));
    }
  }

  /** Oltre la tolleranza di ritardo il livello è perso. */
  checkClock() {
    if (!this.clock) return;
    if (this.lateMinutes > this.clock.grace) {
      const texts = this.data.texts ?? {};
      this.failLines = texts.tooLate ?? null;
      this.failImage = this.picture('tooLate');
      this.endLevel('fail', texts.tooLateBanner);
    }
  }

  checkHazards() {
    if (this.invuln > 0) return;
    const pb = this.player.box();
    const hit = this.entities.find((e) => e.def.hazard && overlaps(pb, e.box()));
    if (hit) this.hurt(hit);
  }

  /** Toglie una vita a causa di un ostacolo (oggetto con `hazard`). */
  hurt(hazard) {
    this.loseLife(hazard.def.hitText);
  }

  /**
   * Toglie una vita. Se il livello non dice `respawnOnHit: false`, il giocatore
   * torna all'ultimo punto di controllo. Ritorna false se le vite sono finite.
   */
  loseLife(text, count = 1, sound = SFX.hurt) {
    this.lives -= count;
    sound?.();
    if (this.lives <= 0) {
      const texts = this.data.texts ?? {};
      this.failLines = texts.noLives ?? null;
      this.endLevel('fail', texts.noLivesBanner);
      return false;
    }
    this.invuln = CONFIG.INVULN_TIME;
    if (this.data.respawnOnHit !== false) {
      this.player.x = this.checkpoint.x;
      this.player.y = this.checkpoint.y;
      this.player.facing = 'down';
    }
    this.admire = 0;
    this.bannerQueue = [];
    this.banner = null;
    if (text) this.showBanner(text, 1.4, null);
    return true;
  }

  /** Buca: Ennio resta fermo un attimo (una volta per passaggio). */
  checkPotholes() {
    const pb = this.player.box();
    const hole = this.entities.find((e) => e.def.stall && overlaps(pb, e.box()));
    if (hole && hole !== this.inHole) {
      this.stall = hole.def.stall;
      SFX.bump();
      if (hole.def.hitText) this.showBanner(hole.def.hitText, 1, null);
    }
    this.inHole = hole ?? null;
  }

  /**
   * Contatto con una macchina del traffico. Da dietro (stessa direzione) si fa
   * la coda; di fronte o di lato è uno scontro e si perde una vita.
   */
  checkCrash() {
    const p = this.player;
    if (this.invuln > 0 || !p.moving || !p.blocked) return;
    const d = DIRS[p.facing];
    const probe = p.box(p.x + d.dx, p.y + d.dy);
    const car = this.traffic.find((c) => overlaps(probe, c.box()));
    if (!car || car.facing === p.facing) return;
    this.loseLife((this.data.texts ?? {}).crash ?? 'SCONTRO!', 1, SFX.crash);
  }

  /** Cambio di tratto di strada: varco ZTL e semaforo rosso. */
  checkCells() {
    const p = this.player;
    const cell = cellOf(p.x + T / 2, p.y + T / 2);
    const prev = this.playerCell;
    this.playerCell = cell;
    for (const street of this.ztlStreets) {
      const near = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]
        .some(([dx, dy]) => street.keys.has(`${cell.cx + dx},${cell.cy + dy}`));
      if (!near) street.armed = true;
    }
    if (cell.cx === prev.cx && cell.cy === prev.cy) return;
    this.wrongWayArmed = true;
    const street = this.ztlStreets.find((z) => z.keys.has(`${cell.cx},${cell.cy}`));
    if (street?.armed) {
      street.armed = false;
      const texts = this.data.texts ?? {};
      if (!this.loseLife(texts.ztl ?? 'VARCO ZTL! -2 VITE', this.data.ztlLives ?? 2, SFX.whistle)) return;
    }
    this.checkRedLight(cell, prev);
  }

  /**
   * Contromano: l'auto non entra nella via, il vigile fa la multa e Ennio
   * torna indietro di qualche pixel. Una multa per tentativo: si riarma
   * cambiando tratto di strada.
   */
  checkWrongWay() {
    const tried = this.wrongWay > 0 && this.player.blocked;
    this.wrongWay = 0;
    if (!tried || !this.wrongWayArmed || this.ending) return;
    this.wrongWayArmed = false;
    const p = this.player;
    const d = DIRS[p.facing];
    for (let i = 0; i < 4 && !this.collides(p.box(p.x - d.dx, p.y - d.dy)); i++) {
      p.x -= d.dx;
      p.y -= d.dy;
    }
    const texts = this.data.texts ?? {};
    this.fine(texts.wrongWay ?? ['MULTA!', 'CONTROMANO', '-1 VITA']);
  }

  /** Entrare in un incrocio col rosso: multa del vigile e una vita in meno. */
  checkRedLight(cell, prev) {
    const light = this.lightAt(cell.cx, cell.cy);
    if (!light) return;
    const axis = cell.cx !== prev.cx ? 'h' : 'v';
    if (light.state(axis, this.time) !== 'red') return;
    const texts = this.data.texts ?? {};
    this.fine(texts.fine ?? ['MULTA!', 'PASSAGGIO COL ROSSO', '-1 VITA']);
  }

  /** Il vigile fa la multa: riquadro (gioco fermo) e una vita in meno. */
  fine(lines) {
    this.popup = { time: this.data.fineDuration ?? 2.5, lines };
    this.loseLife(null, 1, SFX.whistle);
    this.invuln = Math.max(this.invuln, 0.5);
  }

  /** Fermo su un belvedere non ancora usato: dopo ADMIRE_TIME vite piene e checkpoint. */
  checkBelvedere(dt) {
    const pb = this.player.box();
    this.belvedere = this.entities.find((e) => e.def.belvedere && overlaps(pb, e.box())) ?? null;
    const spot = this.belvedere;
    if (!spot || spot.used || this.player.moving) {
      this.admire = 0;
      return;
    }
    this.admire += dt;
    if (this.admire < CONFIG.ADMIRE_TIME) return;

    this.admire = 0;
    spot.used = true;
    this.lives = CONFIG.MAX_LIVES;
    this.checkpoint = { x: spot.x, y: spot.y };
    SFX.heal();
    this.showBanner(`CHE MERAVIGLIA ${this.monumentName(spot)}!`, 1.6, null);
    this.showBanner('VITE RICARICATE', 1.2);
  }

  /**
   * Locale (bar, rosticceria): fermo sulla piazzola per `shop.time` secondi si
   * guadagnano vite, fino al massimo. Una volta per locale; a cuori pieni non
   * succede niente (e il locale resta disponibile).
   */
  checkShops(dt) {
    const pb = this.player.box();
    const spot = this.entities.find((e) => e.def.shop && !e.used && overlaps(pb, e.box())) ?? null;
    if (spot !== this.shop) this.shopTime = 0;
    this.shop = spot;
    if (!spot || this.player.moving || this.lives >= CONFIG.MAX_LIVES) {
      this.shopTime = 0;
      return;
    }
    this.shopTime += dt;
    if (this.shopTime < spot.def.shop.time) return;
    this.shopTime = 0;
    spot.used = true;
    this.lives = Math.min(CONFIG.MAX_LIVES, this.lives + spot.def.shop.lives);
    (SFX[spot.def.shop.sound] ?? SFX.heal)();
    this.showBanner(spot.def.shop.text, 1.8, null);
  }

  /** Casella del palazzo accanto alla piazzola, dove va l'insegna. */
  shopFacade(spot) {
    const tx = Math.round(spot.x / T);
    const ty = Math.round(spot.y / T);
    for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
      const name = this.map.get(tx + dx, ty + dy);
      if (name && TILE_TYPES[name]?.solid) return { tx: tx + dx, ty: ty + dy };
    }
    return { tx, ty: ty - 1 };
  }

  drawShops(r, ox, oy) {
    for (const e of this.entities) {
      const shop = e.def.shop;
      if (!shop) continue;
      const { tx, ty } = this.shopFacade(e);
      r.sprite(e.used ? shop.signUsed : shop.sign, (tx - 1) * T + ox, ty * T + oy);
    }
  }

  drawShopStop(r, ox, oy) {
    const spot = this.shop;
    if (!spot || spot.used || this.ending || this.lives >= CONFIG.MAX_LIVES) return;
    if (this.shopTime > 0) {
      const w = 14;
      const x = Math.round(this.player.x + ox + 1);
      const y = Math.round(this.player.y + oy - 5);
      r.rect(x - 1, y - 1, w + 2, 4, PAL.black);
      r.rect(x, y, Math.round(w * this.shopTime / spot.def.shop.time), 2, PAL.yellow);
    } else {
      r.text(spot.def.shop.hint, CONFIG.WIDTH / 2, VIEW.y + VIEW.h - 10,
        { align: 'center', color: PAL.yellow, shadow: PAL.black });
    }
  }

  monumentName(spot) {
    return spot.name ?? this.data.monument ?? 'IL PANORAMA';
  }

  checkPickups() {
    const pb = this.player.box();
    for (const e of this.entities) {
      if (!e.def.collectible || e.removed || !overlaps(pb, e.box())) continue;
      e.removed = true;
      this.stats.collected[e.kind] = (this.stats.collected[e.kind] ?? 0) + 1;
      SFX.pickup();
      e.def.onCollect?.(this, e);
    }
    this.entities = this.entities.filter((e) => !e.removed);
  }

  updateMissions() {
    const mission = this.currentMission;
    if (!mission) return;
    mission.update(this);
    if (!mission.done) return;

    this.missionIndex++;
    const next = this.currentMission;
    if (next) {
      SFX.mission();
      next.start(this);
      this.showBanner('MISSIONE COMPLETATA!', 1.6, null);
    } else {
      this.finishLevel();
    }
  }

  finishLevel() {
    if (this.clock) {
      const texts = this.data.texts ?? {};
      const arrival = `ARRIVATO ALLE ${formatTime(this.clockNow)}`;
      const late = this.lateMinutes;
      const extra = [].concat((late === 0 ? texts.onTime : texts.late) ?? []);
      this.resultLines = [arrival];
      if (late > 0) this.resultLines.push(`${late} MINUT${late === 1 ? 'O' : 'I'} DI RITARDO`);
      if (extra.length) this.resultLines.push('', ...extra);
      this.resultImage = this.picture(late > 0 ? 'late' : 'onTime');
    }
    this.endLevel('win');
  }

  /** Immagine delle schermate finali scelta dal livello (`pictures`), o null. */
  picture(name) {
    const key = this.data.pictures?.[name];
    if (!key) return null;
    const img = SPRITES.bossScenes[key];
    if (!img) throw new Error(`Livello '${this.data.name}': immagine sconosciuta '${key}'`);
    return img;
  }

  endLevel(kind, failBanner = 'NIENTE PIU VITE!') {
    if (this.ending) return;
    this.ending = kind;
    this.endTimer = kind === 'win' ? 1.5 : 1.2;
    this.bannerQueue = [];
    this.banner = null;
    if (kind === 'win') {
      SFX.level();
      this.showBanner('LIVELLO COMPLETATO!', 2, null);
    } else {
      SFX.gameOver();
      this.showBanner(failBanner, 2, null);
    }
  }

  updateCamera() {
    const { pixelWidth: mw, pixelHeight: mh } = this.map;
    const px = this.player.x + T / 2;
    const py = this.player.y + T / 2;
    // Se la mappa è più piccola della vista viene centrata.
    this.cam.x = mw <= VIEW.w ? (mw - VIEW.w) / 2 : clamp(px - VIEW.w / 2, 0, mw - VIEW.w);
    this.cam.y = mh <= VIEW.h ? (mh - VIEW.h) / 2 : clamp(py - VIEW.h / 2, 0, mh - VIEW.h);
  }

  // --- Draw --------------------------------------------------------------

  draw(r) {
    r.clear(PAL.black);

    const camX = Math.round(this.cam.x);
    const camY = Math.round(this.cam.y);
    const ox = VIEW.x - camX; // offset mondo -> schermo
    const oy = VIEW.y - camY;

    r.clip(VIEW.x, VIEW.y, VIEW.w, VIEW.h, () => {
      this.map.draw(r, camX, camY, ox, oy, VIEW.w, VIEW.h, this.time);
      this.drawOneWayArrows(r, ox, oy);
      this.drawShops(r, ox, oy);
      for (const e of this.entities) e.draw(r, ox, oy);
      this.drawStopLines(r, ox, oy);
      for (const car of this.traffic) this.drawCar(r, car, ox, oy);
      this.drawLights(r, ox, oy);
      this.drawSigns(r, ox, oy);
      // Dopo un colpo il giocatore lampeggia.
      const blink = this.invuln > 0 && Math.floor(this.invuln * 10) % 2 === 0;
      if (!blink && this.ending !== 'fail') this.player.draw(r, ox, oy);
      this.drawAdmire(r, ox, oy);
      this.drawShopStop(r, ox, oy);
    });
    // telefono col navigatore, nella fascia nera a destra della scena (CONFIG.SIDE)
    if (this.phone && !this.ending) {
      this.phone.draw(r, CONFIG.WIDTH + Math.floor((CONFIG.SIDE - PHONE.w) / 2), VIEW.y, {
        px: this.player.x + T / 2, py: this.player.y + T / 2, facing: this.player.facing,
      }, T, this.time);
    }

    this.drawHUD(r);
    if (this.banner) this.drawBanner(r, this.banner.text);
    if (this.popup) this.drawFine(r);
    if (this.paused) this.drawPause(r);
  }

  drawCar(r, car, ox, oy) {
    const set = car.facing === 'up' ? car.look.up : car.facing === 'down' ? car.look.down : car.look.side;
    r.sprite(set[0], car.x + ox, car.y + oy, { flipX: car.facing === 'left' });
  }

  /** Per ogni strada che arriva a un incrocio col semaforo: dove fermarsi e dove sta la lanterna. */
  lightApproaches(light) {
    const X = light.cx * 2 * T;
    const Y = light.cy * 2 * T;
    const all = [
      // la lanterna sta all'angolo alla destra di chi arriva
      { from: [-1, 0], axis: 'h', line: [X - 2, Y + T, 2, T], head: [X - 10, Y + 2 * T + 1] },
      { from: [1, 0], axis: 'h', line: [X + 2 * T, Y, 2, T], head: [X + 2 * T + 1, Y - 20] },
      { from: [0, -1], axis: 'v', line: [X, Y - 2, T, 2], head: [X - 10, Y - 20] },
      { from: [0, 1], axis: 'v', line: [X + T, Y + 2 * T, T, 2], head: [X + 2 * T + 1, Y + 2 * T + 1] },
    ];
    return all.filter(({ from: [dx, dy] }) => this.map.get(2 * (light.cx + dx), 2 * (light.cy + dy)) !== 'building'
      && this.map.get(2 * (light.cx + dx), 2 * (light.cy + dy)) !== null);
  }

  drawStopLines(r, ox, oy) {
    for (const light of this.lights) {
      for (const { line: [x, y, w, h] } of this.lightApproaches(light)) r.rect(x + ox, y + oy, w, h, PAL.white);
    }
  }

  drawLights(r, ox, oy) {
    for (const light of this.lights) {
      for (const { axis, head: [x, y] } of this.lightApproaches(light)) {
        const state = light.state(axis, this.time);
        // alone della luce accesa, per vederla bene sopra i tetti
        const [ly, color] = LIGHT_GLOW[state];
        const cx = x + ox + 4;
        const cy = y + oy + ly;
        r.rect(cx - 6, cy - 3, 13, 7, color, 0.35);
        r.rect(cx - 3, cy - 6, 7, 13, color, 0.35);
        r.sprite(SPRITES.trafficLight[state], x + ox, y + oy);
      }
    }
  }

  /** Frecce bianche dipinte sull'asfalto dei sensi unici. */
  drawOneWayArrows(r, ox, oy) {
    for (const [key, dir] of this.oneWay) {
      const [cx, cy] = key.split(',').map(Number);
      r.sprite(SPRITES.roadArrow[dir], cx * 2 * T + ox + 8, cy * 2 * T + oy + 8);
    }
  }

  /**
   * Cartelli agli imbocchi delle vie: divieto di accesso all'uscita dei sensi
   * unici, cartello ZTL a entrambi gli imbocchi. Stanno alla destra di chi arriva.
   * Accanto a ogni buca, il triangolo di pericolo (vedi placeHoleSigns).
   */
  drawSigns(r, ox, oy) {
    for (const { x, y } of this.holeSigns) r.sprite(SPRITES.holeTriangle, x + ox, y + oy);
    for (const { cells, dir } of this.oneWayStreets) {
      const back = DIRS[dir].back;
      // si entra contromano dall'estremo verso cui punta il senso unico
      r.sprite(SPRITES.noEntry, ...this.signPos(cells, back, 11, 11, ox, oy));
    }
    for (const { cells } of this.ztlStreets) {
      const horizontal = cells[0][1] === cells[cells.length - 1][1];
      for (const dir of horizontal ? ['right', 'left'] : ['down', 'up']) {
        r.sprite(SPRITES.ztlSign, ...this.signPos(cells, dir, 15, 11, ox, oy));
      }
    }
  }

  /**
   * Triangolo di pericolo di ogni buca: attaccato al bordo della strada (1 px
   * di stacco), all'altezza della buca, alla destra di chi ci arriva (la buca è
   * nella sua corsia). Non copre strade, ufficio, semafori, altri cartelli e
   * insegne (se serve scivola lungo la strada di al massimo una casella).
   * Se sotto ci sono facciate o dettagli del tetto, è la casa a fargli posto:
   * la facciata arretra di una casella e lascia un cortile (`map.yard`), il
   * tetto perde comignolo/antenna/terrazza (`map.plainBuilding`); vedi
   * buildingTile. Ritorna le posizioni [{ x, y }].
   */
  placeHoleSigns() {
    const S = 2 * T;
    const pad = (x, y, w, h, m) => ({ x: x - m, y: y - m, w: w + 2 * m, h: h + 2 * m });
    // cose da non coprire (coordinate del mondo)
    const taken = [];
    for (const light of this.lights) {
      // lanterna 9x19 con l'alone (vedi drawLights): da x-2 a x+10, da y-2 a y+20
      for (const { head: [x, y] } of this.lightApproaches(light)) taken.push(pad(x - 2, y - 2, 13, 23, 0));
    }
    for (const { cells, dir } of this.oneWayStreets) {
      const [x, y] = this.signPos(cells, DIRS[dir].back, 11, 11, 0, 0);
      taken.push(pad(x, y, 11, 11, 1));
    }
    for (const { cells } of this.ztlStreets) {
      const horizontal = cells[0][1] === cells[cells.length - 1][1];
      for (const dir of horizontal ? ['right', 'left'] : ['down', 'up']) {
        const [x, y] = this.signPos(cells, dir, 15, 11, 0, 0);
        taken.push(pad(x, y, 15, 11, 1));
      }
    }
    for (const e of this.entities) {
      if (!e.def.shop) continue;
      const { tx, ty } = this.shopFacade(e);
      taken.push(pad((tx - 1) * T, ty * T, 3 * T, T, 1));
    }
    // solo sulle tegole lisce dei tetti: niente facciate, finestre, comignoli, bordi...
    const onBuildings = (box) => {
      const { x, y, w, h } = box;
      for (let ty = Math.floor(y / T); ty <= Math.floor((y + h - 1) / T); ty++) {
        for (let tx = Math.floor(x / T); tx <= Math.floor((x + w - 1) / T); tx++) {
          if (this.map.get(tx, ty) !== 'building') return false;
          for (const r of buildingBusyRects(this.map, tx, ty)) {
            if (overlaps(box, { x: tx * T + r.x, y: ty * T + r.y, w: r.w, h: r.h })) return false;
          }
        }
      }
      return true;
    };
    const free = (box) => onBuildings(box) && !taken.some((t) => overlaps(box, t));
    // come free(), ma i dettagli dei palazzi non contano (la casa fa posto)
    const freeClearing = (box) => {
      const { x, y, w, h } = box;
      for (let ty = Math.floor(y / T); ty <= Math.floor((y + h - 1) / T); ty++) {
        for (let tx = Math.floor(x / T); tx <= Math.floor((x + w - 1) / T); tx++) {
          if (this.map.get(tx, ty) !== 'building') return false;
        }
      }
      return !taken.some((t) => overlaps(box, t));
    };
    this.map.plainBuilding = new Set();
    this.map.yard = new Set();
    const busyUnder = (box) => {
      const out = [];
      for (let ty = Math.floor(box.y / T); ty <= Math.floor((box.y + box.h - 1) / T); ty++) {
        for (let tx = Math.floor(box.x / T); tx <= Math.floor((box.x + box.w - 1) / T); tx++) {
          if (buildingBusyRects(this.map, tx, ty)
            .some((r) => overlaps(box, { x: tx * T + r.x, y: ty * T + r.y, w: r.w, h: r.h }))) out.push([tx, ty]);
        }
      }
      return out;
    };
    // la casa fa posto: facciate -> cortile (la facciata va dietro), tetti -> lisci;
    // si ripete perché spostare una facciata può cambiare le caselle vicine
    const clearUnder = (box) => {
      for (let i = 0; i < 4; i++) {
        const busy = busyUnder(box);
        if (!busy.length) return;
        for (const [tx, ty] of busy) {
          const below = this.map.get(tx, ty + 1);
          const facade = this.map.yard.has(`${tx},${ty + 1}`) || (below !== null && below !== 'building' && below !== 'office');
          this.map[facade ? 'yard' : 'plainBuilding'].add(`${tx},${ty}`);
        }
      }
    };

    /**
     * Primo posto libero per un cartello W x H accanto al tratto (cx, cy):
     * sui lati `sides`, allineato a (hx, hy), spostandosi lungo la strada di
     * al massimo `maxOff` px e staccandosi dal bordo da `minGap` a `maxGap` px.
     */
    const place = (cx, cy, hx, hy, W, H, sides, { minGap, maxGap, maxOff, clear = false }) => {
      const tries = [];
      for (let gap = minGap; gap <= maxGap; gap++) {
        for (let k = 0; k <= maxOff; k++) {
          for (const off of k ? [k, -k] : [0]) tries.push({ gap, off, cost: gap - minGap + k });
        }
      }
      tries.sort((a, b) => a.cost - b.cost);
      for (const side of sides) {
        for (const { gap, off } of tries) {
          const x = side === 'west' ? cx * S - W - gap : side === 'east' ? (cx + 1) * S + gap : Math.round(hx - W / 2) + off;
          const y = side === 'north' ? cy * S - H - gap : side === 'south' ? (cy + 1) * S + gap : Math.round(hy - H / 2) + off;
          const box = { x, y, w: W, h: H };
          if (clear ? freeClearing(box) : free(box)) {
            if (clear) clearUnder(box);
            taken.push(pad(x, y, W, H, 1));
            return { x, y };
          }
        }
      }
      return null;
    };

    const triangles = [];
    for (const { cx, cy, axis, hole } of this.holeCells.values()) {
      const tx = Math.round(hole.x / T);
      const ty = Math.round(hole.y / T);
      // corsia della buca -> verso di marcia (si tiene la destra) -> lato destro
      const going = axis === 'h' ? (ty % 2 ? 'right' : 'left') : (tx % 2 ? 'up' : 'down');
      const right = { right: 'south', left: 'north', down: 'west', up: 'east' }[going];
      const other = { south: 'north', north: 'south', west: 'east', east: 'west' }[right];
      const { w, h } = HOLE_TRIANGLE_SIZE;
      const pos = place(cx, cy, hole.x + T / 2, hole.y + T / 2, w, h, [right, other], { minGap: 1, maxGap: 1, maxOff: T, clear: true });
      if (pos) triangles.push(pos);
      else console.warn(`Livello '${this.data.name}': nessun posto per il triangolo della buca (${tx}, ${ty})`);
    }
    return triangles;
  }

  /** Posizione a schermo del cartello per chi entra nella via `cells` andando verso `dir`. */
  signPos(cells, dir, w, h, ox, oy) {
    const S = 2 * T;
    const xs = cells.map(([cx]) => cx);
    const ys = cells.map(([, cy]) => cy);
    const x0 = Math.min(...xs) * S;
    const x1 = (Math.max(...xs) + 1) * S;
    const y0 = Math.min(...ys) * S;
    const y1 = (Math.max(...ys) + 1) * S;
    switch (dir) {
      case 'right': return [x0 + 1 + ox, y1 + 1 + oy];       // da ovest: a destra c'è il lato sud
      case 'left': return [x1 - w - 1 + ox, y0 - h - 1 + oy]; // da est: lato nord
      case 'down': return [x0 - w - 1 + ox, y0 + 1 + oy];     // da nord: lato ovest
      default: return [x1 + 1 + ox, y1 - h - 1 + oy];         // da sud: lato est
    }
  }

  /** Riquadro con il vigile urbano che fa la multa. */
  drawFine(r) {
    const { lines } = this.popup;
    const w = 200;
    const h = 64;
    const x = Math.floor((CONFIG.WIDTH - w) / 2);
    const y = VIEW.y + Math.floor((VIEW.h - h) / 2);
    r.rect(x, y, w, h, PAL.black);
    r.frame(x, y, w, h, PAL.white);
    r.frame(x + 2, y + 2, w - 4, h - 4, PAL.red);
    const frame = Math.floor(this.popup.time * 6) % 2;
    r.sprite(SPRITES.vigile[frame], x + 8, y + 8, { scale: 3 });
    lines.forEach((line, i) => {
      r.text(line, x + 64, y + 12 + i * 14, {
        color: i === 0 ? PAL.yellow : PAL.white, scale: i === 0 ? 2 : 1,
      });
    });
  }

  drawHUD(r) {
    const W = CONFIG.WIDTH;
    r.rect(0, 0, W, CONFIG.HUD_HEIGHT, PAL.black);
    r.rect(0, CONFIG.HUD_HEIGHT - 1, W, 1, PAL.darkGray);

    r.text(`LIV ${this.index + 1}  ${this.data.name}`, 4, 4, { color: PAL.yellow });

    // In alto a destra: orologio e cuori.
    let right = W - 4;
    if (this.clock) {
      const now = formatTime(this.clockNow);
      const late = this.lateMinutes;
      const color = late === 0 ? PAL.white : PAL.red;
      r.text(now, right, 4, { align: 'right', color });
      right -= textWidth(now) + 8;
    }
    if (this.showLives) {
      for (let i = CONFIG.MAX_LIVES - 1; i >= 0; i--) {
        const img = i < this.lives ? SPRITES.heart : SPRITES.heartEmpty;
        r.sprite(img, right - 7, 3);
        right -= 9;
      }
    }

    const m = this.currentMission;
    if (m) {
      r.text(`> ${m.text}`, 4, 13);
      const p = m.progress(this);
      if (p) r.text(p, W - 4, 13, { align: 'right', color: PAL.lightGreen });
    } else {
      r.text('TUTTE LE MISSIONI COMPLETATE!', 4, 13, { color: PAL.lightGreen });
    }
  }

  /** Suggerimento e barra di avanzamento quando si è su un belvedere. */
  drawAdmire(r, ox, oy) {
    const spot = this.belvedere;
    if (!spot || spot.used || this.ending) return;
    if (this.admire > 0) {
      const w = 14;
      const x = Math.round(this.player.x + ox + 1);
      const y = Math.round(this.player.y + oy - 5);
      r.rect(x - 1, y - 1, w + 2, 4, PAL.black);
      r.rect(x, y, Math.round(w * this.admire / CONFIG.ADMIRE_TIME), 2, PAL.yellow);
    } else {
      r.text(`FERMATI AD AMMIRARE ${this.monumentName(spot)}`, CONFIG.WIDTH / 2,
        VIEW.y + VIEW.h - 10, { align: 'center', color: PAL.yellow, shadow: PAL.black });
    }
  }

  drawBanner(r, text) {
    const w = textWidth(text) + 16;
    const h = 17;
    const x = Math.floor((CONFIG.WIDTH - w) / 2);
    const y = VIEW.y + Math.floor(VIEW.h / 2) - 40;
    r.rect(x, y, w, h, PAL.black);
    r.frame(x, y, w, h, PAL.white);
    r.text(text, CONFIG.WIDTH / 2, y + 6, { align: 'center', color: PAL.yellow });
  }

  drawPause(r) {
    const cx = CONFIG.WIDTH / 2;
    r.rect(0, VIEW.y, VIEW.w, VIEW.h, PAL.black, 0.7);
    r.text('PAUSA', cx, 90, { scale: 2, align: 'center', color: PAL.yellow });
    r.text('ESC: RIPRENDI', cx, 120, { align: 'center' });
    r.text('Q: TORNA AL MENU', cx, 132, { align: 'center' });
    r.text('M: AUDIO ON/OFF', cx, 144, { align: 'center' });
  }
}
