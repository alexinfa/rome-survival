import {
  SPRITES, buildingTile, roadTile, crowdTile, officeTile, worksTile,
} from '../gfx/sprites.js';

/**
 * Tipi di casella. `solid` = il giocatore non può attraversarla.
 * `frames` = animazione (cambia frame ogni 0.5 s).
 * `pick(map, tx, ty, time)` = sprite scelto in base alle caselle vicine
 *   (facciate e tetti, marciapiedi e mezzeria, manifestanti).
 * Le strade sono calpestabili ma ci passano i veicoli.
 */
export const TILE_TYPES = {
  grass: { sprite: SPRITES.tiles.grass, solid: false },
  road: { sprite: SPRITES.tiles.road, pick: roadTile, solid: false },
  crosswalk: { sprite: SPRITES.tiles.crosswalk, solid: false },
  sidewalk: { sprite: SPRITES.tiles.sidewalk, solid: false },
  cobble: { sprite: SPRITES.tiles.cobble, solid: false },
  building: { sprite: SPRITES.tiles.building, pick: buildingTile, solid: true },
  office: { sprite: SPRITES.tiles.building, pick: officeTile, solid: true }, // palazzo con la scritta UFFICIO
  colosseum: { sprite: SPRITES.tiles.colosseum, solid: true },
  water: { frames: SPRITES.tiles.water, solid: true },
  pine: { sprite: SPRITES.tiles.pine, solid: true },
  ruin: { sprite: SPRITES.tiles.ruin, solid: true },
  crowd: { frames: SPRITES.tiles.crowd, pick: crowdTile, solid: true }, // manifestazione: strada bloccata
  works: { sprite: SPRITES.tiles.road, pick: worksTile, solid: true }, // lavori in corso: strada bloccata
  turnstile: { sprite: SPRITES.tiles.turnstile, solid: true },
  turnstileOpen: { sprite: SPRITES.tiles.turnstileOpen, solid: false },
};

/** Carattere nella mappa del livello -> tipo di casella. */
export const DEFAULT_LEGEND = {
  '.': 'grass',
  '=': 'road',
  ':': 'crosswalk',
  '_': 'sidewalk',
  ',': 'cobble',
  '#': 'building',
  'O': 'colosseum',
  'U': 'office',
  '~': 'water',
  'T': 'pine',
  'R': 'ruin',
  'C': 'crowd',
  'W': 'works',
  'D': 'turnstile',
};
