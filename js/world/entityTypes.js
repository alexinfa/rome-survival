import { SPRITES } from '../gfx/sprites.js';
import { SFX } from '../engine/audio.js';

// Superfici su cui camminano i pedoni (turisti ecc.).
const PEDESTRIAN = ['sidewalk', 'cobble', 'grass', 'crosswalk'];

/**
 * Tipi di oggetti che si possono piazzare nei livelli.
 *  - collectible: sparisce quando il giocatore lo tocca e viene conteggiato
 *  - hazard: toglie una vita al contatto; hitText = messaggio mostrato
 *  - stall: secondi in cui il giocatore resta fermo passandoci sopra (buche)
 *  - belvedere: fermandosi sopra si ricaricano le vite (una volta sola)
 *  - shop: piazzola davanti a un locale; fermandosi sopra `shop.time` secondi
 *      si guadagnano `shop.lives` vite (fino al massimo), una volta sola
 *  - move: { axis: 'x'|'y', speed, mode: 'wrap'|'bounce', stayOn: [caselle] }
 *      wrap   = esce da un bordo della mappa e rientra dall'altro (veicoli)
 *      bounce = torna indietro contro caselle solide o fuori da `stayOn`
 *  - flip: specchia lo sprite quando si muove verso sinistra
 *  - bob: piccola animazione su e giù
 *  - hitbox: area di contatto relativa alla casella (16x16)
 *  - onCollect(level, entity): effetto speciale alla raccolta
 */
export const ENTITY_TYPES = {
  // --- Oggetti --------------------------------------------------------------
  ticket: {
    sprite: SPRITES.ticket,
    collectible: true,
    bob: true,
    hitbox: { ox: 2, oy: 4, w: 12, h: 7 },
    onCollect(level) {
      const opened = level.map.replaceTiles('turnstile', 'turnstileOpen');
      if (opened) {
        SFX.door();
        level.showBanner('I TORNELLI SI SONO APERTI!', 1.6, null);
      }
    },
  },

  // Punto di arrivo invisibile (es. la strada davanti al portone dell'ufficio).
  entrance: {
    sprite: null,
    hitbox: { ox: 0, oy: 0, w: 16, h: 16 },
  },

  metro: {
    sprite: SPRITES.metro,
    hitbox: { ox: 3, oy: 0, w: 10, h: 15 },
  },

  belvedere: {
    sprite: SPRITES.belvedere,
    usedSprite: SPRITES.belvedereUsed,
    belvedere: true,
    hitbox: { ox: 3, oy: 3, w: 10, h: 10 },
  },

  // Locali: piazzola di sosta sulla strada, insegna sulla facciata accanto.
  // Sosta di 2 secondi (provvisorio), +1 vita, una volta per locale.
  bar: {
    sprite: SPRITES.parking,
    usedSprite: SPRITES.parkingUsed,
    shop: {
      lives: 1, time: 2,
      sign: SPRITES.barSign, signUsed: SPRITES.barSignUsed,
      hint: 'FERMATI AL BAR',
      sound: 'munch', // gente che mangia
      text: 'UN MARITOZZO CON LA PANNA! +1 VITA',
    },
    hitbox: { ox: 2, oy: 2, w: 12, h: 12 },
  },

  rosticceria: {
    sprite: SPRITES.parking,
    usedSprite: SPRITES.parkingUsed,
    shop: {
      lives: 1, time: 2,
      sign: SPRITES.rosticceriaSign, signUsed: SPRITES.rosticceriaSignUsed,
      hint: 'FERMATI IN ROSTICCERIA',
      sound: 'munch',
      text: 'UN SUPPLÌ! +1 VITA',
    },
    hitbox: { ox: 2, oy: 2, w: 12, h: 12 },
  },

  // --- Ostacoli -------------------------------------------------------------
  // Buca: chi ci passa sopra resta fermo `stall` secondi (provvisorio).
  pothole: {
    sprite: SPRITES.pothole,
    stall: 1,
    hitText: 'BUCA!',
    hitbox: { ox: 3, oy: 6, w: 10, h: 4 },
  },

  scooter: {
    sprite: SPRITES.scooter,
    hazard: true,
    hitText: 'IL MOTORINO NON SI FERMA!',
    flip: true,
    move: { axis: 'x', speed: 36, mode: 'wrap' },
    hitbox: { ox: 1, oy: 5, w: 14, h: 10 },
  },

  tourist: {
    sprite: SPRITES.tourist,
    hazard: true,
    hitText: 'SCUSI, MI FA UNA FOTO?',
    flip: true,
    move: { axis: 'x', speed: 14, mode: 'bounce', stayOn: PEDESTRIAN },
    hitbox: { ox: 4, oy: 4, w: 8, h: 11 },
  },
};

/**
 * Veicoli che il giocatore può guidare: nel livello `player: { vehicle: 'car' }`.
 * I campi diventano opzioni di Player (sprites, speed, hitbox, cornerAssist);
 * il livello può sovrascriverli, es. `player: { vehicle: 'car', speed: 80 }`.
 */
export const VEHICLES = {
  car: {
    sprites: SPRITES.car,
    speed: 72,
    hitbox: { ox: 2, oy: 2, w: 12, h: 12 },
    cornerAssist: 8, // mezza casella: aiuta a imboccare le strade larghe una casella
  },
};

/**
 * Carattere nella mappa del livello -> oggetto ('player' = partenza).
 * Può essere un nome o un oggetto con opzioni per l'istanza
 * (dir: 1/-1, axis, speed, name per i belvedere).
 */
export const DEFAULT_MARKERS = {
  P: 'player',
  b: 'ticket',
  M: 'metro',
  E: 'entrance',
  V: 'belvedere',
  o: 'pothole',
  '>': { kind: 'scooter', dir: 1 },
  '<': { kind: 'scooter', dir: -1 },
  v: { kind: 'scooter', axis: 'y', dir: 1 },
  '^': { kind: 'scooter', axis: 'y', dir: -1 },
  t: 'tourist',
  B: 'bar',          // piazzola davanti al bar: sulla corsia accanto alla casa
  Y: 'rosticceria',  // piazzola davanti alla rosticceria
  // Gestiti a parte da LevelScene (non sono oggetti di ENTITY_TYPES):
  a: 'trafficCar',   // macchina del traffico (cella di strada 2x2)
  S: 'trafficLight', // semaforo: va nella casella in alto a sinistra dell'incrocio
};
