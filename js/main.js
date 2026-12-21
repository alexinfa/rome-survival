import { Game } from './Game.js';
import { loadCustomSprites } from './gfx/sprites.js';
import { unlockAudio } from './engine/audio.js';

// I browser permettono l'audio solo dopo un'interazione dell'utente.
window.addEventListener('keydown', unlockAudio);
window.addEventListener('pointerdown', unlockAudio);

await loadCustomSprites();

const game = new Game(document.getElementById('game'));
game.start();

// Comodo per il debug dalla console del browser: window.game
window.game = game;
