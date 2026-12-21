export const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

/** Collisione tra due rettangoli {x, y, w, h}. */
export const overlaps = (a, b) =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
