// Configurazione globale del gioco.

export const CONFIG = {
  TITLE: 'ROME SURVIVAL',

  // Risoluzione interna (stile NES). Il canvas viene poi scalato a schermo.
  WIDTH: 256,
  HEIGHT: 240,

  // Fasce nere ai lati del canvas (a sinistra e a destra, uguali, per tenere
  // il gioco al centro): a destra ci va il telefono col navigatore.
  SIDE: 58,

  TILE: 16,          // dimensione di una casella in pixel
  HUD_HEIGHT: 24,    // fascia in alto con livello e missione corrente
  FPS: 60,           // aggiornamenti logici al secondo (timestep fisso)

  PLAYER_SPEED: 64,  // pixel al secondo

  MAX_LIVES: 5,      // cuori all'inizio di ogni livello
  INVULN_TIME: 1.5,  // secondi di invulnerabilità dopo un colpo
  ADMIRE_TIME: 1.5,  // secondi fermi su un belvedere per ricaricare le vite

  // Quando avrai disegnato il tuo pupazzetto, salvalo come spritesheet PNG
  // e imposta qui il percorso (vedi README per il formato).
  PLAYER_SPRITESHEET: null, // es. 'assets/sprites/player.png'

  DEBUG: false,       // abilita il tasto N per saltare il livello
  SAVE_KEY: 'romesurvival.save.v1',
};

// Area di gioco sotto l'HUD.
export const VIEW = {
  x: 0,
  y: CONFIG.HUD_HEIGHT,
  w: CONFIG.WIDTH,
  h: CONFIG.HEIGHT - CONFIG.HUD_HEIGHT,
};

// Palette limitata in stile 8 bit: usa solo questi colori.
export const PAL = {
  black: '#000000',
  darkGray: '#505050',
  gray: '#a0a0a0',
  lightGray: '#d0d0d0',
  white: '#fcfcfc',

  darkGreen: '#005800',
  green: '#00a800',
  lightGreen: '#58d854',

  darkBlue: '#0000bc',
  blue: '#0058f8',
  lightBlue: '#3cbcfc',

  darkBrown: '#503000',
  brown: '#ac7c00',
  sand: '#fce0a8',
  sandDark: '#e4a86c',

  red: '#d82800',
  yellow: '#f8b800',
  skin: '#fcbcb0',
  purple: '#6844fc',
  pink: '#f878f8',
};
