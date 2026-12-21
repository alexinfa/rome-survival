import { CONFIG, PAL } from '../config.js';
import { SFX } from '../engine/audio.js';
import { SPRITES } from '../gfx/sprites.js';

export class TitleScene {
  constructor(game) {
    this.game = game;
    this.time = 0;
  }

  get canContinue() {
    return this.game.progress.unlocked > 0;
  }

  update(dt) {
    this.time += dt;
    const input = this.game.input;
    if (input.wasPressed('left') || input.wasPressed('right')) {
      SFX.select();
      this.game.difficulty = this.game.difficulty === 'easy' ? 'hard' : 'easy';
    }
    if (input.wasPressed('confirm')) {
      SFX.select();
      this.game.newGame();
    } else if (this.canContinue && input.wasPressed('continue')) {
      SFX.select();
      this.game.continueGame();
    }
  }

  draw(r) {
    const W = CONFIG.WIDTH;
    const H = CONFIG.HEIGHT;
    const T = CONFIG.TILE;
    const cx = W / 2;

    r.clear(PAL.darkBlue);

    // In basso: marciapiede e strada con un motorino che passa.
    for (let x = 0; x < W; x += T) {
      r.sprite(SPRITES.tiles.sidewalk, x, H - T * 3);
      r.sprite(SPRITES.tiles.road, x, H - T * 2);
      r.sprite(SPRITES.tiles.road, x, H - T);
    }
    const scooterX = ((this.time * 60) % (W + T * 4)) - T * 2;
    r.sprite(SPRITES.scooter, scooterX, H - T * 2 + 4);

    r.text(CONFIG.TITLE, cx, 36, { scale: 3, align: 'center', color: PAL.yellow, shadow: PAL.red });

    // Il personaggio cammina sul posto
    const frame = Math.floor(this.time / 0.25) % 2;
    r.sprite(SPRITES.player.down[frame], cx - T * 1.5, 70, { scale: 3 });

    // Modalità: si cambia con le frecce sinistra/destra
    const easy = this.game.difficulty === 'easy';
    r.text('MODALITÀ', cx, 116, { align: 'center', color: PAL.gray });
    r.text(`< ${easy ? 'FACILE' : 'DIFFICILE'} >`, cx, 124, {
      align: 'center', color: easy ? PAL.lightGreen : PAL.red,
    });

    if (Math.floor(this.time * 2) % 2 === 0) {
      r.text('PREMI INVIO PER INIZIARE', cx, 138, { align: 'center' });
    }
    if (this.canContinue) {
      r.text(`C: CONTINUA (LIVELLO ${this.game.progress.unlocked + 1})`, cx, 150, {
        align: 'center', color: PAL.lightBlue,
      });
    }
    r.text('FRECCE/WASD: MUOVI   ESC: PAUSA', cx, 170, { align: 'center', color: PAL.gray });
    r.text('NEL MENU: FRECCE SX/DX CAMBIANO MODALITÀ', cx, 180, { align: 'center', color: PAL.gray });
  }
}
