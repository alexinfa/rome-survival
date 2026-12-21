// Mappa "azioni" di gioco -> tasti. Per aggiungere comandi basta estendere qui.
export const BINDINGS = {
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  confirm: ['Enter', 'Space', 'KeyZ'],
  pause: ['Escape', 'KeyP'],
  continue: ['KeyC'],
  quit: ['KeyQ'],
  mute: ['KeyM'],
  debugSkip: ['KeyN'],
};

export class Input {
  constructor(bindings = BINDINGS) {
    this.bindings = bindings;
    this.held = new Set();     // tasti tenuti premuti
    this.pressed = new Set();  // tasti premuti in questo frame

    const handled = new Set(Object.values(bindings).flat());

    window.addEventListener('keydown', (e) => {
      if (handled.has(e.code)) e.preventDefault();
      if (!e.repeat) this.pressed.add(e.code);
      this.held.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.held.delete(e.code));
    window.addEventListener('blur', () => this.held.clear());
  }

  /** true finché il tasto dell'azione è tenuto premuto */
  isDown(action) {
    return this.bindings[action]?.some((code) => this.held.has(code)) ?? false;
  }

  /** true solo nel frame in cui il tasto è stato premuto */
  wasPressed(action) {
    return this.bindings[action]?.some((code) => this.pressed.has(code)) ?? false;
  }

  endFrame() {
    this.pressed.clear();
  }
}
