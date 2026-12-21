import { CONFIG, PAL } from '../config.js';
import { makeCanvas, pixelSprite, loadImage, sliceSheet } from '../engine/sprite.js';
import { drawText } from '../engine/font.js';

const T = CONFIG.TILE;
const EMPTY = '................';

// ---------------------------------------------------------------------------
// PERSONAGGIO PLACEHOLDER (16x16) — verrà sostituito dal tuo disegno.
// Legenda: k contorno, h capelli, s pelle, m bocca, b maglia, p pantaloni
// ---------------------------------------------------------------------------
const PLAYER_COLORS = {
  k: PAL.black, h: PAL.darkBrown, s: PAL.skin, m: PAL.red,
  b: PAL.blue, p: PAL.darkBlue, w: PAL.white,
};

const HEAD_DOWN = [
  '.....kkkkkk.....',
  '....khhhhhhk....',
  '...khhhhhhhhk...',
  '...khsssssshk...',
  '...kskssssksk...',
  '...kssssssssk...',
  '....kssmmssk....',
  '.....kssssk.....',
];
const HEAD_UP = [
  '.....kkkkkk.....',
  '....khhhhhhk....',
  '...khhhhhhhhk...',
  '...khhhhhhhhk...',
  '...khhhhhhhhk...',
  '...khhhhhhhhk...',
  '....khhhhhhk....',
  '.....kssssk.....',
];
const HEAD_SIDE = [ // guarda a destra; per sinistra si specchia
  '.....kkkkk......',
  '....khhhhhk.....',
  '...khhhhhhhk....',
  '...khhhhsssk....',
  '...khhhsskssk...',
  '...khhhsssssk...',
  '....khssssmk....',
  '.....kssssk.....',
];
const BODY_FRONT = [
  '....kbbbbbbk....',
  '...kbbbbbbbbk...',
  '...ksbbbbbbsk...',
  '...kkbbbbbbkk...',
];
const BODY_SIDE = [
  '....kbbbbbk.....',
  '....kbbbbbk.....',
  '....kbbsbbk.....',
  '....kbbbbbk.....',
];
const LEGS_FRONT_A = [
  '....kppppppk....',
  '....kppkkppk....',
  '....kkk..kkk....',
  EMPTY,
];
const LEGS_FRONT_B = [
  '....kppppppk....',
  '....kppkkpk.....',
  '....kkk.kk......',
  EMPTY,
];
const LEGS_SIDE_A = [
  '....kpppppk.....',
  '....kpkkkpk.....',
  '....kk...kk.....',
  EMPTY,
];
const LEGS_SIDE_B = [
  '....kpppppk.....',
  '.....kpppk......',
  '.....kkkkk......',
  EMPTY,
];

const player = (...parts) => pixelSprite(parts.flat(), PLAYER_COLORS);

/** Copia ruotata di uno sprite quadrato (angolo in quarti di giro, senso orario). */
function rotated(img, quarters) {
  const n = img.width;
  return makeCanvas(n, n, (ctx) => {
    ctx.translate(n / 2, n / 2);
    ctx.rotate((quarters * Math.PI) / 2);
    ctx.drawImage(img, -n / 2, -n / 2);
  });
}

// ---------------------------------------------------------------------------
// AUTO DI ENNIO (vista dall'alto, muso verso l'alto; le altre direzioni ruotate)
// ---------------------------------------------------------------------------
const CAR_ROWS = [
  EMPTY,
  '....kkkkkkkk....',
  '...kyrrrrrryk...',
  '..gkrrrrrrrrkg..',
  '..gkrrrrrrrrkg..',
  '...krwwwwwwrk...',
  '...kwwwwwwwwk...',
  '...krrrrrrrrk...',
  '...krrrrrrrrk...',
  '...krrrrrrrrk...',
  '...kwwwwwwwwk...',
  '..gkrrrrrrrrkg..',
  '..gkrrrrrrrrkg..',
  '...kmrrrrrrmk...',
  '....kkkkkkkk....',
  EMPTY,
];
const carColors = (body) => ({
  k: PAL.black, r: body, w: PAL.lightBlue, y: PAL.yellow,
  m: body === PAL.red ? PAL.darkBrown : PAL.red, g: PAL.darkGray,
});
const CAR_UP = pixelSprite(CAR_ROWS, carColors(PAL.blue));

/** Sprite in 4 direzioni (up, down, side = verso destra) per un'auto del colore dato. */
function carSet(body) {
  const up = pixelSprite(CAR_ROWS, carColors(body));
  return {
    up: [up, up],
    down: [rotated(up, 2), rotated(up, 2)],
    side: [rotated(up, 1), rotated(up, 1)],
  };
}

// Macchine del traffico: colori diversi da quella di Ennio (blu).
const TRAFFIC_CARS = [PAL.red, PAL.yellow, PAL.green, PAL.white, PAL.gray, PAL.purple, PAL.brown]
  .map(carSet);

// ---------------------------------------------------------------------------
// VIGILE URBANO che fa la multa (2 frame: la penna si muove)
// ---------------------------------------------------------------------------
const VIGILE_TOP = [
  '.....kkkkkk.....',
  '....kwwwwwwk....',
  '...kwwwwwwwwk...',
  '...kkkkkkkkkk...',
  '....kssssssk....',
  '....kskssksk....',
  '....kssssssk....',
  '.....kssssk.....',
  '...kbbbbbbbbk...',
  '..kbwbbbbbbbbk..',
  '..kbbwkkkkkbbk..',
];
const VIGILE_BOTTOM = [
  '...kbbkkkkkbk...',
  '....kbbbbbbk....',
  '....kbbkkbbk....',
  '....kkk..kkk....',
];
const VIGILE_COLORS = {
  k: PAL.black, w: PAL.white, s: PAL.skin, b: PAL.darkBlue, p: PAL.white, r: PAL.red,
};
const VIGILE = [
  pixelSprite([...VIGILE_TOP, '..kwbbkpppkbwk..', ...VIGILE_BOTTOM], VIGILE_COLORS),
  pixelSprite([...VIGILE_TOP, '..kwbbkprpkbwk..', ...VIGILE_BOTTOM], VIGILE_COLORS),
];

// ---------------------------------------------------------------------------
// IL CAPO nelle schermate di fine livello: a sinistra il capo (cordiale se
// Ennio arriva in tempo, irritato o arrabbiatissimo se in ritardo), a destra
// Ennio (sorridente o a testa china). Personaggi 16x24, scena 40x24 (2 frame).
// Legenda capo: k contorno, g capelli grigi, s pelle, r faccia rossa, w bianco,
// j giacca, t cravatta, p pantaloni, a segno della rabbia, f fumo.
// ---------------------------------------------------------------------------
const BOSS_COLORS = {
  k: PAL.black, g: PAL.gray, s: PAL.skin, r: PAL.red, w: PAL.white,
  j: PAL.darkGray, t: PAL.red, p: PAL.darkGray, a: PAL.red, f: PAL.lightGray,
};
const BOSS_LEGS = [
  '...kppppppppk...',
  '...kppppppppk...',
  '...kpppkkpppk...',
  '...kpppkkpppk...',
  '...kpppkkpppk...',
  '..kkkkk..kkkkk..',
];
// irritato: sopracciglia aggrottate, bocca stretta, braccia incrociate
const BOSS_IRRITATED = pixelSprite([
  EMPTY,
  EMPTY,
  EMPTY,
  '....kkkkkkkk....',
  '...kssssssssk...',
  '...gssssssssg...',
  '...gskksskksg...',
  '...kssksskssk...',
  '...kssssssssk...',
  '...ksskkkkssk...',
  '....kssssssk....',
  '..kjjjwttwjjjk..',
  '..kjjjwttwjjjk..',
  '..kjkkkkkkkkjk..',
  '..kjssjjjjssjk..',
  '..kjkkkkkkkkjk..',
  '..kjjjjttjjjjk..',
  '...kjjjjjjjjk...',
  ...BOSS_LEGS,
], BOSS_COLORS);
// arrabbiatissimo: faccia rossa, sopracciglia a V, occhi sbarrati, bocca
// spalancata che urla, pugni alzati (fumo e rabbia a parte)
const BOSS_FURIOUS = pixelSprite([
  EMPTY,
  EMPTY,
  EMPTY,
  '....kkkkkkkk....',
  'ss.krrrrrrrrk.ss',
  'ss.grkrrrrkrg.ss',
  'jj.grrkrrkrrg.jj',
  'jj.krwkrrkwrk.jj',
  'jj.krrkkkkrrk.jj',
  'jj.krkkkkkkrk.jj',
  '.jj.krkkkkrk.jj.',
  '..jkjjwttwjjkj..',
  '..kjjjwttwjjjk..',
  '..kjjjwttwjjjk..',
  '..kjjjjttjjjjk..',
  '...kjjjjjjjjk...',
  '...kjjjjjjjjk...',
  '...kjjjjjjjjk...',
  ...BOSS_LEGS,
], BOSS_COLORS);
// fumo dalla testa e segno della rabbia (2 frame)
const BOSS_STEAM = [
  pixelSprite([
    '..f.........a.a.',
    '.f.f.........a..',
    '..f.........a.a.',
  ], BOSS_COLORS),
  pixelSprite([
    '.f..........a.a.',
    '..f.f........a..',
    '.f..........a.a.',
  ], BOSS_COLORS),
];
// Ennio con la testa china: si vede soprattutto la testa dall'alto, poco
// della fronte e gli occhi bassi; la testa scende sulle spalle (niente collo)
const ENNIO_HEAD_BOWED = pixelSprite([
  EMPTY,
  EMPTY,
  EMPTY,
  EMPTY,
  EMPTY,
  EMPTY,
  '.....kkkkkk.....',
  '....khhhhhhk....',
  '...khhhhhhhhk...',
  '...khhhhhhhhk...',
  '...khhhhhhhhk...',
  '...khhsssshhk...',
  '....kskkkksk....',
  '...kbkkkkkkbk...',
  '...kbbbbbbbbk...',
  '...kbbbbbbbbk...',
  '...kbbbssbbbk...',
  '....kbbbbbbk....',
  '....kppppppk....',
  '....kppppppk....',
  '....kppkkppk....',
  '....kppkkppk....',
  '....kppkkppk....',
  '...kkkk..kkkk...',
], PLAYER_COLORS);

// cordiale (arrivo in tempo): sorriso, sopracciglia alzate, saluta con la mano
const BOSS_CORDIAL = pixelSprite([
  EMPTY,
  EMPTY,
  EMPTY,
  '....kkkkkkkk....',
  '...kssssssssk...',
  '...gskksskksg...',
  '...gssssssssg...',
  '...kssksskssk...',
  '...kskssssksk...',
  '...ksskkkkssk...',
  '....kssssssk....',
  '..kjjjwttwjjjk..',
  '..kjjjwttwjjjk..',
  '..kjjjwttwjjjk..',
  '..kjjjjttjjjjk..',
  '..sjjjjjjjjjjk..',
  '...kjjjjjjjjk...',
  '...kjjjjjjjjk...',
  ...BOSS_LEGS,
], BOSS_COLORS);
// braccio alzato che saluta (2 frame: la mano si sposta)
const BOSS_WAVE = [
  pixelSprite([
    EMPTY, EMPTY, EMPTY, EMPTY,
    '..............ss',
    '..............ss',
    '..............j.',
    '..............j.',
    '..............j.',
    '..............j.',
    '.............jj.',
  ], BOSS_COLORS),
  pixelSprite([
    EMPTY, EMPTY, EMPTY, EMPTY,
    '.............ss.',
    '.............ss.',
    '..............j.',
    '..............j.',
    '..............j.',
    '..............j.',
    '.............jj.',
  ], BOSS_COLORS),
];
// Ennio a testa alta, sorridente (arrivo in tempo)
const ENNIO_SMILING = pixelSprite([
  EMPTY,
  EMPTY,
  EMPTY,
  EMPTY,
  EMPTY,
  '.....kkkkkk.....',
  '....khhhhhhk....',
  '...khhhhhhhhk...',
  '...khsssssshk...',
  '...kskssssksk...',
  '...kssssssssk...',
  '...kskssssksk...',
  '....kskkkksk....',
  '.....kssssk.....',
  '....kbbbbbbk....',
  '...kbbbbbbbbk...',
  '...ksbbbbbbsk...',
  '....kbbbbbbk....',
  '....kppppppk....',
  '....kppppppk....',
  '....kppkkppk....',
  '....kppkkppk....',
  '....kppkkppk....',
  '...kkkk..kkkk...',
], PLAYER_COLORS);

/** Scena del capo (40x24): capo a sinistra (con un'aggiunta), Ennio a destra. */
function bossScene(boss, extra = null, shake = 0, ennio = ENNIO_HEAD_BOWED) {
  return makeCanvas(40, 24, (ctx) => {
    ctx.drawImage(boss, shake, 0);
    if (extra) ctx.drawImage(extra, shake, 0);
    ctx.drawImage(ennio, 24, 0);
  });
}
const BOSS_SCENES = {
  // in tempo: capo cordiale che saluta, Ennio sorridente
  cordial: [bossScene(BOSS_CORDIAL, BOSS_WAVE[0], 0, ENNIO_SMILING), bossScene(BOSS_CORDIAL, BOSS_WAVE[1], 0, ENNIO_SMILING)],
  // ritardo entro la tolleranza: capo irritato ma non arrabbiato
  mild: [bossScene(BOSS_IRRITATED)],
  // ritardo oltre la tolleranza: capo arrabbiatissimo (trema, fuma)
  angry: [bossScene(BOSS_FURIOUS, BOSS_STEAM[0], 0), bossScene(BOSS_FURIOUS, BOSS_STEAM[1], 1)],
};

// Lanterna del semaforo (9x19): bordo bianco per staccarla dai tetti, luci
// tonde 5x5; la luce dello stato è accesa (con riflesso), le altre spente ma colorate.
const LIGHT_LAMPS = {
  red: [2, PAL.red, '#5c1a1a'],
  yellow: [7, PAL.yellow, '#5c4a12'],
  green: [12, PAL.lightGreen, '#1a4a22'],
};
const TRAFFIC_LIGHT = Object.fromEntries(Object.keys(LIGHT_LAMPS).map((state) => [state,
  makeCanvas(9, 19, (ctx) => {
    ctx.fillStyle = PAL.white;
    ctx.fillRect(0, 0, 9, 19);
    ctx.fillStyle = PAL.black;
    ctx.fillRect(1, 1, 7, 17);
    for (const [name, [y, on, off]] of Object.entries(LIGHT_LAMPS)) {
      const lit = name === state;
      ctx.fillStyle = lit ? on : off;
      ctx.fillRect(3, y, 3, 5);
      ctx.fillRect(2, y + 1, 5, 3);
      if (lit) {
        ctx.fillStyle = PAL.white;
        ctx.fillRect(3, y + 1, 1, 1);
      }
    }
  })]));

// Freccia bianca dipinta sull'asfalto dei sensi unici (16x16, verso destra; ruotata per le altre).
const ROAD_ARROW_RIGHT = pixelSprite([
  '................',
  '................',
  '................',
  '................',
  '..........w.....',
  '..........ww....',
  '..........www...',
  '..wwwwwwwwwwww..',
  '..wwwwwwwwwwww..',
  '..........www...',
  '..........ww....',
  '..........w.....',
  '................',
  '................',
  '................',
  '................',
], { w: PAL.white });

// Piazzola di sosta davanti a un locale (16x16): riquadro giallo tratteggiato.
function parkingSpot(color) {
  return makeCanvas(T, T, (ctx) => {
    ctx.fillStyle = color;
    for (let i = 1; i < 15; i += 3) {
      ctx.fillRect(i, 1, 2, 1);
      ctx.fillRect(i, 14, 2, 1);
      ctx.fillRect(1, i, 1, 2);
      ctx.fillRect(14, i, 1, 2);
    }
  });
}

/**
 * Insegna di un locale (48x16) da mettere sulla facciata: tenda a righe e
 * scritta. `used` = già visitato: insegna spenta.
 */
function shopSign(label, stripe, used = false) {
  const W = 3 * T;
  return makeCanvas(W, T, (ctx) => {
    // tenda a righe
    for (let x = 0; x < W; x += 4) {
      ctx.fillStyle = (x / 4) % 2 ? PAL.white : (used ? PAL.gray : stripe);
      ctx.fillRect(x, 9, 4, 5);
    }
    ctx.fillStyle = PAL.black;
    ctx.fillRect(0, 14, W, 1);
    // insegna
    ctx.fillStyle = PAL.black;
    ctx.fillRect(0, 0, W, 9);
    ctx.fillStyle = used ? PAL.darkGray : PAL.white;
    ctx.fillRect(1, 1, W - 2, 7);
    ctx.fillStyle = PAL.black;
    ctx.fillRect(2, 2, W - 4, 5);
    drawText(ctx, label, Math.floor((W - (label.length * 4 - 1)) / 2), 2, used ? PAL.gray : PAL.yellow);
  });
}

// Divieto di accesso (11x11): cerchio rosso con la barra bianca.
const NO_ENTRY = pixelSprite([
  '...kkkkk...',
  '..krrrrrk..',
  '.krrrrrrrk.',
  'krrrrrrrrrk',
  'krrrrrrrrrk',
  'krwwwwwwwrk',
  'krrrrrrrrrk',
  'krrrrrrrrrk',
  '.krrrrrrrk.',
  '..krrrrrk..',
  '...kkkkk...',
], { k: PAL.black, r: PAL.red, w: PAL.white });

// Cartello ZTL (15x11): pannello bianco con la scritta rossa.
const ZTL_SIGN = pixelSprite([
  'kkkkkkkkkkkkkkk',
  'kwwwwwwwwwwwwwk',
  'kwwwwwwwwwwwwwk',
  'kwrrrwrrrwrwwwk',
  'kwwwrwwrwwrwwwk',
  'kwwrwwwrwwrwwwk',
  'kwrwwwwrwwrwwwk',
  'kwrrrwwrwwrrrwk',
  'kwwwwwwwwwwwwwk',
  'kwwwwwwwwwwwwwk',
  'kkkkkkkkkkkkkkk',
], { k: PAL.black, w: PAL.white, r: PAL.red });

// Triangolo di pericolo del codice della strada (11x10), messo accanto alla
// buca: bordo rosso, fondo bianco, simbolo nero (strada deformata).
const HOLE_TRIANGLE = pixelSprite([
  '.....k.....',
  '....krk....',
  '....rwr....',
  '...rwwwr...',
  '...rwwwr...',
  '..rwwwwwr..',
  '..rwkwkwr..',
  '.rwkkkkkwr.',
  '.rwwwwwwwr.',
  'krrrrrrrrrk',
], { k: PAL.black, r: PAL.red, w: PAL.white });

// ---------------------------------------------------------------------------
// OGGETTI
// ---------------------------------------------------------------------------
const TICKET = pixelSprite([
  EMPTY, EMPTY, EMPTY, EMPTY,
  '..kkkkkkkkkkkk..',
  '..kwwwwwwwwwwk..',
  '..kwrrrwwbbbwk..',
  '..kwwwwwwwwwwk..',
  '..kwbbbbbbbbwk..',
  '..kwwwwwwwwwwk..',
  '..kkkkkkkkkkkk..',
  EMPTY, EMPTY, EMPTY, EMPTY, EMPTY,
], { k: PAL.black, w: PAL.white, r: PAL.red, b: PAL.blue });

const METRO = pixelSprite([
  '...kkkkkkkkkk...',
  '...krrrrrrrrk...',
  '...krwrrrrwrk...',
  '...krwwrrwwrk...',
  '...krwrwwrwrk...',
  '...krwrrrrwrk...',
  '...krwrrrrwrk...',
  '...krrrrrrrrk...',
  '...kkkkkkkkkk...',
  '.......kk.......',
  '.......kk.......',
  '.......kk.......',
  '.......kk.......',
  '.......kk.......',
  '.....kkkkkk.....',
  EMPTY,
], { k: PAL.black, w: PAL.white, r: PAL.red });

const STAR_ROWS = [
  EMPTY, EMPTY,
  '.......k........',
  '......kyk.......',
  '......kyk.......',
  '.kkkkkyyykkkkk..',
  '..kyyyyyyyyyk...',
  '...kyyyyyyyk....',
  '....kyyyyyk.....',
  '....kyykyyk.....',
  '...kyyk.kyyk....',
  '...kyk...kyk....',
  '...kk.....kk....',
  EMPTY, EMPTY, EMPTY,
];
const BELVEDERE = pixelSprite(STAR_ROWS, { k: PAL.black, y: PAL.yellow });
const BELVEDERE_USED = pixelSprite(STAR_ROWS, { k: PAL.darkGray, y: PAL.gray });


// ---------------------------------------------------------------------------
// OSTACOLI
// ---------------------------------------------------------------------------
const POTHOLE = pixelSprite([
  EMPTY, EMPTY, EMPTY, EMPTY, EMPTY,
  '....dddddddd....',
  '..ddkkkkkkkkdd..',
  '.dkkkkkkkkkkkkd.',
  '.dkkkkkkkkkkkkd.',
  '..ddkkkkkkkkdd..',
  '....dddddddd....',
  EMPTY, EMPTY, EMPTY, EMPTY, EMPTY,
], { k: PAL.black, d: PAL.darkGray });

// Motorino con pilota, guarda a destra (a sinistra viene specchiato).
const SCOOTER = pixelSprite([
  EMPTY,
  '......kkkk......',
  '.....khhhhk.....',
  '.....khhhwwk....',
  '......kssk......',
  '.....kbbbbk.....',
  '....kbbbbbbkk...',
  '....kbbbbbk.kk..',
  '....kppppk...k..',
  '..kkkppppkkkkrk.',
  '.krrrrrrrrrrrrk.',
  '.krwrrrrrrrrrrk.',
  '..kkrrrkkkkrrkk.',
  '..kkk......kkk..',
  '.kgggk....kgggk.',
  '..kkk......kkk..',
], {
  k: PAL.black, h: PAL.yellow, w: PAL.lightBlue, s: PAL.skin,
  b: PAL.green, p: PAL.darkBlue, r: PAL.red, g: PAL.gray,
});

const TOURIST = pixelSprite([
  '......kkkk......',
  '.....kwwwwk.....',
  '...kkkkkkkkkk...',
  '....kssssssk....',
  '....kskssksk....',
  '....kssssssk....',
  '.....kssssk.....',
  '...kyyyyyyyyk...',
  '..ksyykkkkyysk..',
  '..ksyykgwkyysk..',
  '...kyykkkkyyk...',
  '....kbbbbbbk....',
  '....kbbkkbbk....',
  '....ksk..ksk....',
  '....kwk..kwk....',
  '...kkkk..kkkk...',
], {
  k: PAL.black, w: PAL.white, s: PAL.skin, y: PAL.pink,
  g: PAL.gray, b: PAL.lightBlue,
});

// ---------------------------------------------------------------------------
// HUD
// ---------------------------------------------------------------------------
const HEART_ROWS = [
  '.kk.kk.',
  'krrkrrk',
  'krrrrrk',
  '.krrrk.',
  '..krk..',
  '...k...',
];
const HEART = pixelSprite(HEART_ROWS, { k: PAL.black, r: PAL.red });
const HEART_EMPTY = pixelSprite(HEART_ROWS, { k: PAL.black, r: PAL.darkGray });

// ---------------------------------------------------------------------------
// TILE (disegnate in modo procedurale)
// ---------------------------------------------------------------------------
function rng(seed) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function speckle(ctx, seed, color, count) {
  const r = rng(seed);
  ctx.fillStyle = color;
  for (let i = 0; i < count; i++) ctx.fillRect(Math.floor(r() * T), Math.floor(r() * T), 1, 1);
}

function paintGrass(ctx, seed = 7) {
  ctx.fillStyle = PAL.green;
  ctx.fillRect(0, 0, T, T);
  const r = rng(seed);
  for (let i = 0; i < 8; i++) {
    const x = Math.floor(r() * 15);
    const y = Math.floor(r() * 14) + 1;
    ctx.fillStyle = PAL.darkGreen;
    ctx.fillRect(x, y, 1, 2);
    ctx.fillStyle = PAL.lightGreen;
    ctx.fillRect(x + 1, y, 1, 1);
  }
}

function paintRoad(ctx) {
  ctx.fillStyle = PAL.darkGray;
  ctx.fillRect(0, 0, T, T);
  speckle(ctx, 11, PAL.gray, 6);
  speckle(ctx, 23, PAL.black, 6);
}

function paintSidewalk(ctx) {
  ctx.fillStyle = PAL.lightGray;
  ctx.fillRect(0, 0, T, T);
  ctx.fillStyle = PAL.gray;
  ctx.fillRect(0, 7, T, 1);
  ctx.fillRect(0, 15, T, 1);
  ctx.fillRect(7, 0, 1, 7);
  ctx.fillRect(15, 8, 1, 7);
}

const tileGrass = makeCanvas(T, T, (ctx) => paintGrass(ctx));
const tileRoad = makeCanvas(T, T, paintRoad);
const tileSidewalk = makeCanvas(T, T, paintSidewalk);

// Strisce pedonali (su una strada orizzontale).
const tileCrosswalk = makeCanvas(T, T, (ctx) => {
  paintRoad(ctx);
  ctx.fillStyle = PAL.white;
  for (const y of [1, 5, 9, 13]) ctx.fillRect(2, y, 12, 2);
});

// Sampietrini: blocchetti di porfido sfalsati.
function paintCobble(ctx) {
  ctx.fillStyle = PAL.darkGray;
  ctx.fillRect(0, 0, T, T);
  for (let row = 0; row < 4; row++) {
    const offset = row % 2 ? 2 : 0;
    for (let x = -offset; x < T; x += 4) {
      ctx.fillStyle = PAL.gray;
      ctx.fillRect(x, row * 4, 3, 3);
      ctx.fillStyle = PAL.lightGray;
      ctx.fillRect(x, row * 4, 1, 1);
    }
  }
}
const tileCobble = makeCanvas(T, T, paintCobble);

// Manifestazione: gente in piazza con le bandiere (2 frame, le bandiere sventolano).
const FLAG_COLORS = [PAL.red, PAL.white, PAL.yellow];
const tileCrowd = [0, 1].map((frame) => makeCanvas(T, T, (ctx) => {
  paintCobble(ctx);
  // teste viste dall'alto
  for (const [hx, hy] of [[1, 9], [6, 11], [11, 8], [3, 13], [9, 13], [13, 12]]) {
    ctx.fillStyle = PAL.black;
    ctx.fillRect(hx, hy, 3, 3);
    ctx.fillStyle = PAL.darkBrown;
    ctx.fillRect(hx, hy, 2, 2);
  }
  // aste e bandiere
  [[2, 1], [8, 3], [13, 0]].forEach(([px, py], i) => {
    ctx.fillStyle = PAL.black;
    ctx.fillRect(px, py, 1, 8);
    ctx.fillStyle = FLAG_COLORS[i];
    const wave = (frame + i) % 2;
    ctx.fillRect(px + 1, py + wave, 3, 2);
    ctx.fillRect(px + 1, py + 2 - wave, 2, 1);
  });
}));

// Palazzo visto dall'alto: tetto di coppi in terracotta.
const tileBuilding = makeCanvas(T, T, (ctx) => {
  ctx.fillStyle = PAL.sandDark;
  ctx.fillRect(0, 0, T, T);
  for (let row = 0; row < 4; row++) {
    const y = row * 4;
    ctx.fillStyle = PAL.brown;
    ctx.fillRect(0, y + 3, T, 1);
    ctx.fillStyle = PAL.red;
    const offset = row % 2 ? 2 : 0;
    for (let x = offset; x < T; x += 4) ctx.fillRect(x, y + 1, 2, 2);
  }
});

// Facciata del Colosseo: travertino con due ordini di archi.
const tileColosseum = makeCanvas(T, T, (ctx) => {
  ctx.fillStyle = PAL.sand;
  ctx.fillRect(0, 0, T, T);
  ctx.fillStyle = PAL.sandDark;
  ctx.fillRect(0, 0, T, 1);
  ctx.fillRect(0, 7, T, 1);
  ctx.fillRect(0, 15, T, 1);
  for (const y of [2, 10]) {
    for (const x of [1, 9]) {
      ctx.fillStyle = PAL.darkBrown;
      ctx.fillRect(x + 1, y, 4, 5);
      ctx.fillRect(x + 2, y - 1, 2, 1);
      ctx.fillStyle = PAL.black;
      ctx.fillRect(x + 2, y + 1, 2, 4);
    }
  }
});

const tileWater = [0, 1].map((frame) => makeCanvas(T, T, (ctx) => {
  ctx.fillStyle = PAL.blue;
  ctx.fillRect(0, 0, T, T);
  ctx.fillStyle = PAL.lightBlue;
  for (const [wx, wy] of [[2, 3], [9, 6], [4, 10], [11, 13]]) {
    ctx.fillRect((wx + frame * 2) % 12, wy, 4, 1);
  }
}));

// Pino marittimo: chioma larga e piatta "a ombrello".
const tilePine = makeCanvas(T, T, (ctx) => {
  paintGrass(ctx, 3);
  ctx.fillStyle = PAL.black;
  ctx.fillRect(6, 8, 4, 8);
  ctx.fillStyle = PAL.darkBrown;
  ctx.fillRect(7, 8, 2, 7);
  for (let y = 0; y < 10; y++) {
    for (let x = 0; x < T; x++) {
      const dx = (x - 7.5) / 8;
      const dy = (y - 4.5) / 5;
      const d = Math.hypot(dx, dy);
      if (d >= 1) continue;
      if (d >= 0.82) ctx.fillStyle = PAL.black;
      else if (dy < -0.2 && dx < 0.3) ctx.fillStyle = PAL.green;
      else ctx.fillStyle = PAL.darkGreen;
      ctx.fillRect(x, y, 1, 1);
    }
  }
});

// Colonna in rovina sull'erba.
const tileRuin = makeCanvas(T, T, (ctx) => {
  paintGrass(ctx, 5);
  ctx.fillStyle = PAL.black;
  ctx.fillRect(4, 3, 8, 13);
  ctx.fillStyle = PAL.lightGray;
  ctx.fillRect(5, 4, 6, 11);
  ctx.fillStyle = PAL.gray;
  for (const x of [6, 8]) ctx.fillRect(x, 5, 1, 10);
  ctx.fillStyle = PAL.white;
  ctx.fillRect(5, 4, 6, 1);
  ctx.fillRect(3, 14, 10, 2);
});

// Tornello della metro: chiuso (sbarra) e aperto.
function paintTurnstile(ctx, open) {
  paintSidewalk(ctx);
  ctx.fillStyle = PAL.black;
  ctx.fillRect(1, 2, 3, 12);
  ctx.fillRect(12, 2, 3, 12);
  ctx.fillStyle = PAL.gray;
  ctx.fillRect(2, 3, 1, 10);
  ctx.fillRect(13, 3, 1, 10);
  if (!open) {
    ctx.fillStyle = PAL.black;
    ctx.fillRect(3, 6, 10, 3);
    ctx.fillStyle = PAL.red;
    ctx.fillRect(4, 7, 8, 1);
  } else {
    ctx.fillStyle = PAL.lightGreen;
    ctx.fillRect(2, 1, 1, 1);
    ctx.fillRect(13, 1, 1, 1);
  }
}
const tileTurnstile = makeCanvas(T, T, (ctx) => paintTurnstile(ctx, false));
const tileTurnstileOpen = makeCanvas(T, T, (ctx) => paintTurnstile(ctx, true));

// ---------------------------------------------------------------------------
// CITTÀ: caselle che cambiano disegno in base alle caselle vicine
// (facciate dove c'è una strada davanti, tetti altrove, marciapiedi lungo le
// case, mezzeria sui rettilinei). Gli sprite vengono creati al primo uso e
// tenuti in cache.
// ---------------------------------------------------------------------------
const cityCache = new Map();
function cached(key, make) {
  let img = cityCache.get(key);
  if (!img) {
    img = make();
    cityCache.set(key, img);
  }
  return img;
}

/** Numero pseudo-casuale stabile per una casella: stessa casella, stesso disegno. */
function hash(x, y) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

const WALL_COLORS = [PAL.sandDark, PAL.sand, PAL.skin, PAL.lightGray];
const AWNING_COLORS = [PAL.red, PAL.darkGreen, PAL.darkBlue];

function paintRoofTiles(ctx, y0 = 0) {
  ctx.fillStyle = PAL.red;
  ctx.fillRect(0, y0, T, T - y0);
  for (let y = y0; y < T; y += 4) {
    const offset = ((y - y0) / 4) % 2 ? 2 : 0;
    ctx.fillStyle = PAL.darkBrown;
    ctx.fillRect(0, y + 3, T, 1);
    for (let x = offset; x < T; x += 4) {
      ctx.fillStyle = PAL.darkBrown;
      ctx.fillRect(x + 3, y, 1, 3);
      ctx.fillStyle = PAL.sandDark;
      ctx.fillRect(x, y, 2, 1);
    }
  }
}

function paintWindow(ctx, x, y, shutters) {
  ctx.fillStyle = PAL.black;
  ctx.fillRect(x, y, 4, 5);
  ctx.fillStyle = PAL.darkBlue;
  ctx.fillRect(x + 1, y + 1, 2, 3);
  ctx.fillStyle = PAL.lightBlue;
  ctx.fillRect(x + 1, y + 1, 1, 1);
  if (shutters) {
    ctx.fillStyle = PAL.darkGreen;
    ctx.fillRect(x - 1, y, 1, 5);
    ctx.fillRect(x + 4, y, 1, 5);
  }
  ctx.fillStyle = PAL.white;
  ctx.fillRect(x - 1, y + 5, 6, 1);
}

/** Facciata vista di fronte: gronda in alto, muro colorato, finestre, porte, negozi. */
function facadeTile(wall, kind, edgeW, edgeE) {
  return cached(`facade:${wall}:${kind}:${edgeW}:${edgeE}`, () => makeCanvas(T, T, (ctx) => {
    paintRoofTiles(ctx);
    ctx.fillStyle = PAL.darkBrown;
    ctx.fillRect(0, 3, T, 1);
    ctx.fillStyle = WALL_COLORS[wall];
    ctx.fillRect(0, 4, T, 10);
    ctx.fillStyle = PAL.gray; // zoccolo
    ctx.fillRect(0, 14, T, 2);

    if (kind === 'door') {
      paintWindow(ctx, 2, 6, true);
      ctx.fillStyle = PAL.black;
      ctx.fillRect(8, 7, 6, 9);
      ctx.fillStyle = PAL.brown;
      ctx.fillRect(9, 8, 4, 8);
      ctx.fillStyle = PAL.darkBrown;
      ctx.fillRect(11, 8, 1, 8);
      ctx.fillStyle = PAL.yellow;
      ctx.fillRect(10, 12, 1, 1);
    } else if (kind === 'shop') {
      const awning = AWNING_COLORS[wall % AWNING_COLORS.length];
      for (let x = 0; x < T; x += 2) {
        ctx.fillStyle = (x / 2) % 2 ? PAL.white : awning;
        ctx.fillRect(x, 5, 2, 3);
      }
      ctx.fillStyle = PAL.black;
      ctx.fillRect(0, 8, T, 1);
      ctx.fillRect(2, 9, 12, 5);
      ctx.fillStyle = PAL.lightBlue;
      ctx.fillRect(3, 10, 10, 3);
      ctx.fillStyle = PAL.white;
      ctx.fillRect(4, 10, 2, 1);
    } else if (kind === 'balcony') {
      paintWindow(ctx, 2, 5, true);
      paintWindow(ctx, 10, 5, true);
      ctx.fillStyle = PAL.black;
      ctx.fillRect(0, 11, T, 1);
      for (let x = 1; x < T; x += 3) ctx.fillRect(x, 11, 1, 3);
      for (const x of [2, 7, 12]) {
        ctx.fillStyle = PAL.green;
        ctx.fillRect(x, 9, 2, 2);
        ctx.fillStyle = x === 7 ? PAL.yellow : PAL.pink;
        ctx.fillRect(x, 9, 1, 1);
      }
    } else {
      paintWindow(ctx, 2, 6, kind === 'shutters');
      paintWindow(ctx, 10, 6, kind === 'shutters');
    }

    ctx.fillStyle = PAL.darkBrown; // spigoli della casa verso la strada
    if (edgeW) ctx.fillRect(0, 3, 1, 13);
    if (edgeE) ctx.fillRect(15, 3, 1, 13);
  }));
}

/** Cortile lastricato davanti a una casa spostata indietro (lì c'è un cartello). */
function yardTile() {
  return cached('yard', () => makeCanvas(T, T, (ctx) => {
    ctx.fillStyle = PAL.lightGray;
    ctx.fillRect(0, 0, T, T);
    ctx.fillStyle = PAL.gray;
    for (let y = 3; y < T; y += 4) ctx.fillRect(0, y, T, 1);
    for (let y = 0; y < T; y += 4) {
      for (let x = (y / 4) % 2 ? 1 : 5; x < T; x += 8) ctx.fillRect(x, y, 1, 3);
    }
  }));
}

/** Tetto visto dall'alto, con bordi verso le strade e qualche dettaglio. */
function roofTile(edgeN, edgeW, edgeE, detail) {
  return cached(`roof:${edgeN}:${edgeW}:${edgeE}:${detail}`, () => makeCanvas(T, T, (ctx) => {
    paintRoofTiles(ctx);
    if (detail === 'chimney') {
      ctx.fillStyle = PAL.black;
      ctx.fillRect(9, 3, 5, 7);
      ctx.fillStyle = PAL.lightGray;
      ctx.fillRect(10, 4, 3, 5);
      ctx.fillStyle = PAL.darkGray;
      ctx.fillRect(10, 4, 3, 1);
    } else if (detail === 'antenna') {
      ctx.fillStyle = PAL.black;
      ctx.fillRect(6, 3, 1, 9);
      ctx.fillRect(3, 5, 7, 1);
      ctx.fillRect(4, 8, 5, 1);
    } else if (detail === 'terrace') {
      ctx.fillStyle = PAL.darkBrown;
      ctx.fillRect(2, 2, 12, 12);
      ctx.fillStyle = PAL.sand;
      ctx.fillRect(3, 3, 10, 10);
      ctx.fillStyle = PAL.sandDark;
      for (let y = 3; y < 13; y += 2) ctx.fillRect(3 + (y % 4 === 1 ? 0 : 1), y, 10, 1);
      for (const [x, y] of [[3, 3], [11, 3], [3, 11], [11, 11]]) {
        ctx.fillStyle = PAL.green;
        ctx.fillRect(x, y, 2, 2);
        ctx.fillStyle = PAL.darkGreen;
        ctx.fillRect(x + 1, y + 1, 1, 1);
      }
    }
    ctx.fillStyle = PAL.darkBrown;
    if (edgeN) ctx.fillRect(0, 0, T, 1);
    if (edgeW) ctx.fillRect(0, 0, 1, T);
    if (edgeE) ctx.fillRect(15, 0, 1, T);
  }));
}

const FACADE_KINDS = ['shutters', 'shutters', 'windows', 'door', 'shop', 'balcony', 'shutters', 'door'];
const ROOF_DETAILS = ['chimney', 'antenna', 'terrace'];

/**
 * Com'è fatta la casella 'building' in (tx, ty): facciata (strada sotto), tetto
 * o cortile. `map.yard` = caselle dove la casa si è spostata indietro per far
 * posto a un cartello: lì c'è un cortile lastricato e la facciata passa alla
 * casella dietro. `map.plainBuilding` = tetti senza comignoli, antenne, terrazze.
 */
function buildingLook(map, tx, ty) {
  if (map.yard?.has(`${tx},${ty}`)) return { yard: true };
  const open = (x, y) => {
    if (map.yard?.has(`${x},${y}`)) return true;
    const name = map.get(x, y);
    return name !== null && name !== 'building' && name !== 'office';
  };
  const edgeW = open(tx - 1, ty);
  const edgeE = open(tx + 1, ty);
  const plain = !!map.plainBuilding?.has(`${tx},${ty}`);
  if (open(tx, ty + 1)) {
    const wall = hash(tx >> 1, ty) % WALL_COLORS.length; // case larghe 2 caselle
    const kind = FACADE_KINDS[hash(tx, ty) % FACADE_KINDS.length];
    return { facade: true, wall, kind, edgeW, edgeE };
  }
  const h = hash(tx, ty + 1000) % 10;
  const detail = !plain && h < ROOF_DETAILS.length ? ROOF_DETAILS[h] : 'none';
  return { facade: false, edgeN: open(tx, ty - 1), edgeW, edgeE, detail };
}

/** Sprite di una casella 'building' in (tx, ty). */
export function buildingTile(map, tx, ty) {
  const b = buildingLook(map, tx, ty);
  if (b.yard) return yardTile();
  return b.facade
    ? facadeTile(b.wall, b.kind, b.edgeW, b.edgeE)
    : roofTile(b.edgeN, b.edgeW, b.edgeE, b.detail);
}

// Parti disegnate dei dettagli del tetto (coordinate nella casella), vedi roofTile.
const ROOF_DETAIL_RECTS = {
  chimney: [9, 3, 5, 7],
  antenna: [3, 3, 7, 9],
  terrace: [2, 2, 12, 12],
};

/**
 * Parti "occupate" della casella 'building' (tx, ty), cioè tutto tranne le
 * tegole lisce del tetto: facciata (muro, finestre, porte, zoccolo), dettagli
 * del tetto (comignolo, antenna, terrazza) e bordi verso la strada.
 * Rettangoli { x, y, w, h } in coordinate della casella. Serve a mettere i
 * cartelli sui palazzi senza coprire niente.
 */
export function buildingBusyRects(map, tx, ty) {
  const b = buildingLook(map, tx, ty);
  const rects = [];
  if (b.yard) return rects; // cortile: libero
  if (b.facade) {
    rects.push({ x: 0, y: 3, w: T, h: T - 3 });
    return rects;
  }
  const d = ROOF_DETAIL_RECTS[b.detail];
  if (d) rects.push({ x: d[0], y: d[1], w: d[2], h: d[3] });
  if (b.edgeN) rects.push({ x: 0, y: 0, w: T, h: 1 });
  if (b.edgeW) rects.push({ x: 0, y: 0, w: 1, h: T });
  if (b.edgeE) rects.push({ x: T - 1, y: 0, w: 1, h: T });
  return rects;
}

const ROADLIKE = new Set(['road', 'crosswalk', 'crowd', 'works']);
const isRoadName = (name) => ROADLIKE.has(name);

/**
 * Sprite di una casella 'road' in (tx, ty): marciapiede lungo le case, tombini,
 * linea di mezzeria. Su una strada larga 1 casella la mezzeria è al centro;
 * su una larga 2 è sul bordo tra le due corsie.
 */
export function roadTile(map, tx, ty) {
  const road = (x, y) => isRoadName(map.get(x, y));
  const n = road(tx, ty - 1);
  const s = road(tx, ty + 1);
  const w = road(tx - 1, ty);
  const e = road(tx + 1, ty);
  // corsia di una strada orizzontale larga 2: la vicina sopra o sotto prosegue anche lei
  const hLane = w && e && (n !== s) && road(tx - 1, n ? ty - 1 : ty + 1) && road(tx + 1, n ? ty - 1 : ty + 1)
    && !road(tx, n ? ty - 2 : ty + 2);
  const vLane = n && s && (w !== e) && road(w ? tx - 1 : tx + 1, ty - 1) && road(w ? tx - 1 : tx + 1, ty + 1)
    && !road(w ? tx - 2 : tx + 2, ty);
  let line = '';
  if (w && e && !n && !s) line = 'h';
  else if (n && s && !w && !e) line = 'v';
  else if (hLane) line = n ? 'top' : 'bottom';
  else if (vLane) line = w ? 'left' : 'right';
  if (map.noDivider?.has(`${tx},${ty}`) && line.length > 1) line = ''; // senso unico: niente mezzeria
  const manhole = line && hash(tx, ty) % 9 === 0;
  // mezzeria tratteggiata, oppure continua dove il livello lo dice (map.solidDivider)
  const solid = line.length > 1 && !!map.solidDivider?.has(`${tx},${ty}`);
  return cached(`road:${n}${s}${w}${e}:${line}:${manhole}:${solid}`, () => makeCanvas(T, T, (ctx) => {
    paintRoad(ctx);
    ctx.fillStyle = PAL.white;
    const dashes = solid ? [[0, T]] : [[2, 4], [10, 4]]; // [inizio, lunghezza]
    for (const [a, len] of dashes) {
      if (line === 'h') ctx.fillRect(a, 7, len, 1);
      if (line === 'v') ctx.fillRect(7, a, 1, len);
      if (line === 'top') ctx.fillRect(a, 0, len, 1);
      if (line === 'bottom') ctx.fillRect(a, 15, len, 1);
      if (line === 'left') ctx.fillRect(0, a, 1, len);
      if (line === 'right') ctx.fillRect(15, a, 1, len);
    }
    if (manhole) {
      ctx.fillStyle = PAL.black;
      ctx.fillRect(6, 6, 4, 4);
      ctx.fillStyle = PAL.gray;
      ctx.fillRect(7, 7, 2, 2);
    }
    // marciapiede stretto dove c'è una casa
    const curb = (x, y, w2, h2, ix, iy, iw, ih) => {
      ctx.fillStyle = PAL.lightGray;
      ctx.fillRect(x, y, w2, h2);
      ctx.fillStyle = PAL.gray;
      ctx.fillRect(ix, iy, iw, ih);
    };
    if (!n) curb(0, 0, T, 2, 0, 2, T, 1);
    if (!s) curb(0, 14, T, 2, 0, 13, T, 1);
    if (!w) curb(0, 0, 2, T, 2, n ? 0 : 2, 1, T - (n ? 0 : 2) - (s ? 0 : 3));
    if (!e) curb(14, 0, 2, T, 13, n ? 0 : 2, 1, T - (n ? 0 : 2) - (s ? 0 : 3));
  }));
}

// Ufficio: palazzo moderno con l'insegna "UFFICIO", vetrate e portone a vetri.
// Occupa un rettangolo di caselle 'office': si disegna l'edificio intero
// e ogni casella ne mostra la sua parte. Il portone è sulla fila più bassa.
function officeBuilding(n, m = 1) {
  return cached(`office:${n}:${m}`, () => makeCanvas(n * T, m * T, (ctx) => {
    const W = n * T;
    const top = (m - 1) * T; // la fila col portone
    // muro
    ctx.fillStyle = PAL.black;
    ctx.fillRect(0, 0, W, m * T);
    ctx.fillStyle = PAL.lightGray;
    ctx.fillRect(1, 1, W - 2, m * T - 2);
    // piani alti: file di finestre a nastro
    for (let y = 10; y < top; y += 6) {
      ctx.fillStyle = PAL.darkBlue;
      ctx.fillRect(2, y, W - 4, 4);
      ctx.fillStyle = PAL.lightBlue;
      for (let x = 3; x < W - 3; x += 4) ctx.fillRect(x, y, 1, 2);
    }
    ctx.save();
    ctx.translate(0, top);
    for (let x = 3; x < W - 3; x += 4) {
      ctx.fillStyle = PAL.darkBlue;
      ctx.fillRect(x, 9, 3, 5);
      ctx.fillStyle = PAL.lightBlue;
      ctx.fillRect(x, 9, 1, 2);
    }
    if (m > 1) ctx.translate(0, -top); // con più file l'insegna sta in cima
    // insegna
    const label = W >= 32 ? 'UFFICIO' : 'UFF';
    ctx.fillStyle = PAL.black;
    ctx.fillRect(1, 1, W - 2, 7);
    ctx.fillStyle = PAL.darkBlue;
    ctx.fillRect(2, 1, W - 4, 6);
    drawText(ctx, label, Math.floor((W - (label.length * 4 - 1)) / 2), 2, PAL.white);
    if (m > 1) ctx.translate(0, top);
    // portone a vetri al centro, con pensilina
    const dx = Math.floor(W / 2) - 4;
    ctx.fillStyle = PAL.black;
    ctx.fillRect(dx - 1, 8, 10, 1);
    ctx.fillRect(dx, 9, 8, 7);
    ctx.fillStyle = PAL.lightBlue;
    ctx.fillRect(dx + 1, 10, 2, 6);
    ctx.fillRect(dx + 5, 10, 2, 6);
    ctx.fillStyle = PAL.white;
    ctx.fillRect(dx + 1, 10, 1, 2);
    ctx.fillRect(dx + 5, 10, 1, 2);
    ctx.fillStyle = PAL.yellow;
    ctx.fillRect(dx + 3, 13, 1, 1);
    ctx.fillRect(dx + 4, 13, 1, 1);
    // zoccolo
    ctx.fillStyle = PAL.gray;
    ctx.fillRect(1, 15, dx - 1, 1);
    ctx.fillRect(dx + 8, 15, W - dx - 9, 1);
    ctx.restore();
  }));
}

/** Sprite di una casella 'office' in (tx, ty): la sua parte dell'edificio. */
export function officeTile(map, tx, ty) {
  const isOffice = (x, y) => map.get(x, y) === 'office';
  let x0 = tx;
  while (isOffice(x0 - 1, ty)) x0--;
  let y0 = ty;
  while (isOffice(tx, y0 - 1)) y0--;
  let n = 0;
  while (isOffice(x0 + n, ty)) n++;
  let m = 0;
  while (isOffice(tx, y0 + m)) m++;
  const i = tx - x0;
  const j = ty - y0;
  return cached(`officePart:${n}:${m}:${i}:${j}`, () => makeCanvas(T, T, (ctx) => {
    ctx.drawImage(officeBuilding(n, m), i * T, j * T, T, T, 0, 0, T, T);
  }));
}

// Lavori in corso: terra smossa, transenne bianche e rosse verso la strada,
// operaio, coni, sabbia e scavo (in base alla posizione nel cantiere).
function paintBarrier(ctx, x, y, w, h) {
  const horizontal = w > h;
  const len = horizontal ? w : h;
  for (let i = 0; i < len; i += 2) {
    ctx.fillStyle = (i / 2) % 2 ? PAL.white : PAL.red;
    if (horizontal) ctx.fillRect(x + i, y, 2, h);
    else ctx.fillRect(x, y + i, w, 2);
  }
}

function paintCone(ctx, x, y) {
  ctx.fillStyle = PAL.black;
  ctx.fillRect(x, y + 5, 5, 1);
  ctx.fillStyle = PAL.red;
  ctx.fillRect(x + 2, y, 1, 5);
  ctx.fillRect(x + 1, y + 2, 3, 3);
  ctx.fillStyle = PAL.white;
  ctx.fillRect(x + 1, y + 3, 3, 1);
}

export function worksTile(map, tx, ty) {
  const road = (x, y) => isRoadName(map.get(x, y)) && map.get(x, y) !== 'works';
  const n = road(tx, ty - 1);
  const s = road(tx, ty + 1);
  const w = road(tx - 1, ty);
  const e = road(tx + 1, ty);
  const part = (tx % 2) + (ty % 2) * 2;
  return cached(`works:${n}${s}${w}${e}:${part}`, () => makeCanvas(T, T, (ctx) => {
    ctx.fillStyle = PAL.brown;
    ctx.fillRect(0, 0, T, T);
    speckle(ctx, 31 + part, PAL.darkBrown, 14);
    speckle(ctx, 47 + part, PAL.sandDark, 6);
    if (part === 0) { // operaio con casco e giubbotto
      ctx.fillStyle = PAL.black;
      ctx.fillRect(5, 3, 6, 11);
      ctx.fillStyle = PAL.yellow;
      ctx.fillRect(6, 3, 4, 2);
      ctx.fillStyle = PAL.skin;
      ctx.fillRect(6, 5, 4, 2);
      ctx.fillStyle = PAL.yellow;
      ctx.fillRect(6, 7, 4, 4);
      ctx.fillStyle = PAL.white;
      ctx.fillRect(6, 9, 4, 1);
      ctx.fillStyle = PAL.darkBlue;
      ctx.fillRect(6, 11, 4, 3);
    } else if (part === 1) {
      paintCone(ctx, 5, 5);
    } else if (part === 2) { // mucchio di sabbia
      ctx.fillStyle = PAL.sandDark;
      ctx.fillRect(3, 9, 10, 4);
      ctx.fillRect(5, 7, 6, 2);
      ctx.fillStyle = PAL.sand;
      ctx.fillRect(6, 7, 3, 2);
    } else { // scavo con pala
      ctx.fillStyle = PAL.black;
      ctx.fillRect(3, 5, 9, 7);
      ctx.fillStyle = PAL.darkBrown;
      ctx.fillRect(4, 6, 7, 5);
      ctx.fillStyle = PAL.gray;
      ctx.fillRect(11, 2, 1, 7);
      ctx.fillRect(10, 9, 3, 2);
    }
    if (n) paintBarrier(ctx, 0, 0, T, 3);
    if (s) paintBarrier(ctx, 0, 13, T, 3);
    if (w) paintBarrier(ctx, 0, 0, 3, T);
    if (e) paintBarrier(ctx, 13, 0, 3, T);
  }));
}

// Manifestanti: personaggi con la bandiera, colori diversi per ognuno.
const PROTESTER_LOOKS = [
  { h: PAL.black, b: PAL.red, p: PAL.darkBlue, f: [PAL.red, PAL.white] },
  { h: PAL.darkBrown, b: PAL.green, p: PAL.darkGray, f: [PAL.yellow, PAL.red] },
  { h: PAL.yellow, b: PAL.lightBlue, p: PAL.darkBlue, f: [PAL.white, PAL.lightBlue] },
  { h: PAL.gray, b: PAL.yellow, p: PAL.darkBrown, f: [PAL.green, PAL.white] },
  { h: PAL.brown, b: PAL.pink, p: PAL.darkBlue, f: [PAL.purple, PAL.yellow] },
  { h: PAL.black, b: PAL.white, p: PAL.darkGreen, f: [PAL.red, PAL.yellow] },
];

function protester(look, frame) {
  const body = pixelSprite([
    ...HEAD_DOWN, ...BODY_FRONT, LEGS_FRONT_A[frame === 0 ? 0 : 1],
  ], { ...PLAYER_COLORS, h: look.h, b: look.b, p: look.p });
  return makeCanvas(T, T, (ctx) => {
    ctx.drawImage(body, 0, 3 - frame); // il secondo frame salta di 1 pixel
    ctx.fillStyle = PAL.darkBrown; // asta
    ctx.fillRect(13, 0, 1, 15);
    ctx.fillStyle = PAL.skin; // mano sull'asta
    ctx.fillRect(12, 11 - frame, 2, 1);
    // bandiera che sventola: due bande di colore
    const [c1, c2] = look.f;
    for (let x = 8; x < 13; x++) {
      const dy = frame === 0 ? 0 : (x % 2);
      ctx.fillStyle = c1;
      ctx.fillRect(x, dy, 1, 2);
      ctx.fillStyle = c2;
      ctx.fillRect(x, dy + 2, 1, 1);
    }
  });
}

/** Sprite di una casella 'crowd' in (tx, ty): sampietrini + un manifestante. */
export function crowdTile(map, tx, ty, time) {
  const look = hash(tx, ty) % PROTESTER_LOOKS.length;
  const flip = hash(ty, tx) % 2 === 1;
  const frame = (Math.floor(time * 3) + tx) % 2;
  return cached(`crowd:${look}:${flip}:${frame}`, () => makeCanvas(T, T, (ctx) => {
    paintCobble(ctx);
    const img = protester(PROTESTER_LOOKS[look], frame);
    if (flip) {
      ctx.translate(T, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(img, 0, 0);
  }));
}

// ---------------------------------------------------------------------------

export const SPRITES = {
  player: {
    down: [player(HEAD_DOWN, BODY_FRONT, LEGS_FRONT_A), player(HEAD_DOWN, BODY_FRONT, LEGS_FRONT_B)],
    up: [player(HEAD_UP, BODY_FRONT, LEGS_FRONT_A), player(HEAD_UP, BODY_FRONT, LEGS_FRONT_B)],
    side: [player(HEAD_SIDE, BODY_SIDE, LEGS_SIDE_A), player(HEAD_SIDE, BODY_SIDE, LEGS_SIDE_B)],
  },
  trafficCars: TRAFFIC_CARS,
  vigile: VIGILE,
  bossScenes: BOSS_SCENES,
  trafficLight: TRAFFIC_LIGHT,
  roadArrow: {
    right: ROAD_ARROW_RIGHT,
    down: rotated(ROAD_ARROW_RIGHT, 1),
    left: rotated(ROAD_ARROW_RIGHT, 2),
    up: rotated(ROAD_ARROW_RIGHT, 3),
  },
  noEntry: NO_ENTRY,
  parking: parkingSpot(PAL.yellow),
  parkingUsed: parkingSpot(PAL.gray),
  barSign: shopSign('BAR', PAL.green),
  barSignUsed: shopSign('BAR', PAL.green, true),
  rosticceriaSign: shopSign('ROSTICCERIA', PAL.red),
  rosticceriaSignUsed: shopSign('ROSTICCERIA', PAL.red, true),
  ztlSign: ZTL_SIGN,
  holeTriangle: HOLE_TRIANGLE,

  car: {
    up: [CAR_UP, CAR_UP],
    down: [rotated(CAR_UP, 2), rotated(CAR_UP, 2)],
    side: [rotated(CAR_UP, 1), rotated(CAR_UP, 1)], // verso destra
  },

  ticket: TICKET,
  metro: METRO,
  belvedere: BELVEDERE,
  belvedereUsed: BELVEDERE_USED,
  pothole: POTHOLE,
  scooter: SCOOTER,
  tourist: TOURIST,
  heart: HEART,
  heartEmpty: HEART_EMPTY,
  tiles: {
    grass: tileGrass,
    road: tileRoad,
    crosswalk: tileCrosswalk,
    sidewalk: tileSidewalk,
    cobble: tileCobble,
    crowd: tileCrowd,
    building: tileBuilding,
    colosseum: tileColosseum,
    water: tileWater,
    pine: tilePine,
    ruin: tileRuin,
    turnstile: tileTurnstile,
    turnstileOpen: tileTurnstileOpen,
  },
};

/**
 * Se in config.js è impostato PLAYER_SPRITESHEET, sostituisce il placeholder
 * con il tuo disegno. Formato: PNG con frame 16x16,
 *   riga 0 = giù (2 frame), riga 1 = su (2 frame), riga 2 = lato destro (2 frame).
 */
export async function loadCustomSprites() {
  const src = CONFIG.PLAYER_SPRITESHEET;
  if (!src) return;
  try {
    const img = await loadImage(src);
    SPRITES.player.down = sliceSheet(img, T, T, 0, 2);
    SPRITES.player.up = sliceSheet(img, T, T, 1, 2);
    SPRITES.player.side = sliceSheet(img, T, T, 2, 2);
  } catch (err) {
    console.warn('Spritesheet del giocatore non caricato, uso il placeholder.', err);
  }
}
