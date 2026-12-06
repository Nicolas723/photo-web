export type Size = { w: number; h: number }
export type Rect = { x: number; y: number; w: number; h: number }

/** Rectángulo que ocupa una imagen dentro de una caja con `object-fit: contain` (centrada, sin recortar ni ampliar de más). */
export function containRect(box: Size, natural: Size): Rect {
  if (box.w <= 0 || box.h <= 0 || natural.w <= 0 || natural.h <= 0) return { x: 0, y: 0, w: Math.max(box.w, 0), h: Math.max(box.h, 0) }
  const scale = Math.min(box.w / natural.w, box.h / natural.h)
  const w = natural.w * scale
  const h = natural.h * scale
  return { x: (box.w - w) / 2, y: (box.h - h) / 2, w, h }
}
