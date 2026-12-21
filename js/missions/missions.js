import { overlaps } from '../engine/math.js';

/**
 * Le missioni di un livello vengono svolte in ordine: solo quella corrente
 * è attiva. Quando sono tutte completate, il livello è finito.
 *
 * Per creare un nuovo tipo di missione:
 *   1. estendi Mission (implementa update e, se serve, start/progress)
 *   2. registralo in MISSION_TYPES con un nome
 *   3. usalo nei livelli: { type: 'nome', text: '...', ...parametri }
 */
export class Mission {
  constructor(def) {
    this.def = def;
    this.text = def.text ?? '';
    this.done = false;
  }

  /** Chiamata quando la missione diventa quella attiva. */
  start(level) {}

  /** Chiamata a ogni frame mentre è attiva: imposta this.done = true quando completata. */
  update(level) {}

  /** Testo di avanzamento mostrato nell'HUD (es. "2/5"). */
  progress(level) {
    return '';
  }
}

/** Raccogli N oggetti di un tipo. { item: 'gem', count: 3 | 'all' } */
export class CollectMission extends Mission {
  start(level) {
    this.target = this.def.count === 'all' || this.def.count == null
      ? level.totals[this.def.item] ?? 0
      : this.def.count;
  }

  collected(level) {
    return level.stats.collected[this.def.item] ?? 0;
  }

  update(level) {
    if (this.collected(level) >= this.target) this.done = true;
  }

  progress(level) {
    return `${Math.min(this.collected(level), this.target)}/${this.target}`;
  }
}

/** Raggiungi un oggetto del livello. { target: 'flag' } */
export class ReachMission extends Mission {
  update(level) {
    const pb = level.player.box();
    if (level.entities.some((e) => e.kind === this.def.target && overlaps(pb, e.box()))) {
      this.done = true;
    }
  }
}

export const MISSION_TYPES = {
  collect: CollectMission,
  reach: ReachMission,
};

export function createMission(def) {
  const Type = MISSION_TYPES[def.type];
  if (!Type) throw new Error(`Tipo di missione sconosciuto: '${def.type}'`);
  return new Type(def);
}
