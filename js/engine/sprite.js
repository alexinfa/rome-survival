// Utility per creare sprite: da "pixel art testuale", da disegno procedurale
// o da immagini PNG (spritesheet).

export function makeCanvas(w, h, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  draw?.(ctx);
  return canvas;
}

/**
 * Crea uno sprite da righe di caratteri. Ogni carattere è un colore
 * definito in `colors`; i caratteri non mappati (es. '.') sono trasparenti.
 */
export function pixelSprite(rows, colors) {
  const w = Math.max(...rows.map((r) => r.length));
  if (rows.some((r) => r.length !== w)) {
    console.warn('pixelSprite: righe di lunghezza diversa', rows);
  }
  return makeCanvas(w, rows.length, (ctx) => {
    rows.forEach((row, y) => {
      [...row].forEach((ch, x) => {
        const color = colors[ch];
        if (!color) return;
        ctx.fillStyle = color;
        ctx.fillRect(x, y, 1, 1);
      });
    });
  });
}

export function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Impossibile caricare ${src}`));
    img.src = src;
  });
}

/** Ritaglia `count` frame consecutivi dalla riga `row` di uno spritesheet. */
export function sliceSheet(img, frameW, frameH, row, count) {
  return Array.from({ length: count }, (_, i) =>
    makeCanvas(frameW, frameH, (ctx) =>
      ctx.drawImage(img, i * frameW, row * frameH, frameW, frameH, 0, 0, frameW, frameH),
    ),
  );
}
