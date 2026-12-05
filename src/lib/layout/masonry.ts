import type { Box } from './justified'

/** Reparte índices en columnas: cada foto va a la columna más baja (empate → la de menor índice). */
export function masonryColumns(boxes: Box[], columns: number): number[][] {
  const n = Math.max(1, Math.floor(columns))
  const cols: number[][] = Array.from({ length: n }, () => [])
  const heights = new Array<number>(n).fill(0)
  boxes.forEach((box, index) => {
    let target = 0
    for (let c = 1; c < n; c++) if (heights[c] < heights[target]) target = c
    cols[target].push(index)
    heights[target] += box.height / box.width
  })
  return cols
}
