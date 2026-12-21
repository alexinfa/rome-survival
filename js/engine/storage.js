import { CONFIG } from '../config.js';

// Salvataggio dei progressi nel localStorage del browser.
// `unlocked` = indice del livello più avanzato sbloccato,
// `difficulty` = ultima modalità scelta ('easy' | 'hard').

export function loadProgress() {
  try {
    const data = JSON.parse(localStorage.getItem(CONFIG.SAVE_KEY));
    if (data && typeof data.unlocked === 'number') return { difficulty: 'easy', ...data };
  } catch {
    // salvataggio assente o corrotto
  }
  return { unlocked: 0, difficulty: 'easy' };
}

export function saveProgress(progress) {
  try {
    localStorage.setItem(CONFIG.SAVE_KEY, JSON.stringify(progress));
  } catch {
    // localStorage non disponibile (es. navigazione privata)
  }
}

export function resetProgress() {
  try {
    localStorage.removeItem(CONFIG.SAVE_KEY);
  } catch {
    // ignora
  }
}
