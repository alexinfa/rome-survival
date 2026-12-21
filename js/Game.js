import { CONFIG, PAL } from './config.js';
import { Renderer } from './engine/Renderer.js';
import { Input } from './engine/Input.js';
import { loadProgress, saveProgress } from './engine/storage.js';
import { LEVELS } from './levels/index.js';
import { TitleScene } from './scenes/TitleScene.js';
import { MessageScene } from './scenes/MessageScene.js';
import { Music } from './engine/music.js';
import { LevelScene } from './scenes/LevelScene.js';

/**
 * Gestisce il loop principale e il flusso tra le scene
 * (titolo -> intro livello -> livello -> livello completato / game over -> ...).
 */
export class Game {
  constructor(canvas) {
    this.renderer = new Renderer(canvas);
    this.input = new Input();
    this.progress = loadProgress();
    this.scene = null;

    this.step = 1 / CONFIG.FPS;
    this.accumulator = 0;
    this.lastTime = 0;

    this.goToTitle();
  }

  start() {
    requestAnimationFrame(this.frame);
  }

  // Timestep fisso: la logica gira sempre a 60 aggiornamenti/s,
  // indipendentemente dalla frequenza dello schermo.
  frame = (now) => {
    if (!this.lastTime) this.lastTime = now;
    const dt = Math.min((now - this.lastTime) / 1000, 0.25);
    this.lastTime = now;

    this.accumulator += dt;
    while (this.accumulator >= this.step) {
      this.scene.update(this.step);
      this.input.endFrame();
      this.accumulator -= this.step;
    }

    this.scene.draw(this.renderer);
    requestAnimationFrame(this.frame);
  };

  setScene(scene) {
    Music.stop();
    this.scene = scene;
  }

  // --- Flusso di gioco ---------------------------------------------------

  goToTitle() {
    this.setScene(new TitleScene(this));
  }

  /** Modalità scelta nel titolo: 'easy' (tempo più dilatato) o 'hard'. */
  get difficulty() {
    return this.progress.difficulty === 'hard' ? 'hard' : 'easy';
  }

  set difficulty(value) {
    this.progress.difficulty = value;
    saveProgress(this.progress);
  }

  newGame() {
    this.startLevel(0);
  }

  continueGame() {
    this.startLevel(Math.min(this.progress.unlocked, LEVELS.length - 1));
  }

  startLevel(index) {
    if (index >= LEVELS.length) {
      this.setScene(new MessageScene(this, {
        title: 'HAI VINTO!',
        lines: ['SEI SOPRAVVISSUTO A ROMA!', '', 'NUOVI QUARTIERI IN ARRIVO...'],
        prompt: 'PREMI INVIO PER IL MENU',
        onConfirm: () => this.goToTitle(),
      }));
      return;
    }

    const level = LEVELS[index];
    const lines = [];
    if (level.intro) lines.push(...[].concat(level.intro), '');
    lines.push('MISSIONI:');
    level.missions.forEach((m, i) => lines.push(`${i + 1}. ${m.text}`));
    if (level.clock) lines.push('', `MODALITÀ ${this.difficulty === 'easy' ? 'FACILE' : 'DIFFICILE'}`);

    this.setScene(new MessageScene(this, {
      title: `LIVELLO ${index + 1}`,
      subtitle: level.name,
      lines,
      onConfirm: () => this.setScene(new LevelScene(this, index)),
    }));
  }

  failLevel(index, lines = null, image = null) {
    this.setScene(new MessageScene(this, {
      title: 'GAME OVER',
      titleColor: PAL.red,
      lines: lines ?? ['ROMA TI HA SCONFITTO... PER ORA.'],
      image,
      prompt: 'PREMI INVIO PER RIPROVARE',
      onConfirm: () => this.startLevel(index),
    }));
  }

  completeLevel(index, { time = 0, lines = null, image = null } = {}) {
    const next = index + 1;
    const unlocked = Math.min(next, LEVELS.length - 1);
    if (unlocked > this.progress.unlocked) {
      this.progress.unlocked = unlocked;
      saveProgress(this.progress);
    }

    const secs = Math.floor(time);
    const timeText = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;

    this.setScene(new MessageScene(this, {
      title: 'LIVELLO COMPLETATO!',
      titleScale: 1,
      lines: lines ?? [`TEMPO: ${timeText}`],
      image,
      onConfirm: () => this.startLevel(next),
    }));
  }
}
