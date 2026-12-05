export type Box = { width: number; height: number }
export type JustifiedRow = { height: number; items: { index: number; width: number }[] }

const round = (n: number) => Math.round(n * 100) / 100

/**
 * Filas justificadas (estilo Flickr): se agregan fotos hasta que la fila, escalada para llenar
 * el ancho, queda a la altura objetivo o menos. La última fila incompleta no se estira.
 */
export function justifyRows(boxes: Box[], containerWidth: number, targetHeight: number, gap: number): JustifiedRow[] {
  if (!boxes.length || containerWidth <= 0 || targetHeight <= 0) return []
  const maxHeight = targetHeight * 1.5
  const rows: JustifiedRow[] = []
  let current: number[] = []
  let aspectSum = 0

  const close = (height: number, fill: boolean) => {
    const h = Math.min(height, maxHeight)
    const items = current.map((index) => ({ index, width: round((boxes[index].width / boxes[index].height) * h) }))
    if (fill && h === height && items.length) {
      // Corrige el redondeo para que la fila mida exactamente el ancho disponible.
      const others = items.slice(0, -1).reduce((s, i) => s + i.width, 0)
      items[items.length - 1].width = round(containerWidth - gap * (items.length - 1) - others)
    }
    rows.push({ height: round(h), items })
    current = []
    aspectSum = 0
  }

  boxes.forEach((box, index) => {
    const aspect = box.width / box.height
    const fillWith = (containerWidth - gap * current.length) / (aspectSum + aspect)
    if (fillWith <= targetHeight && current.length > 0) {
      // ¿Queda mejor cerrar la fila sin esta foto? (evita filas aplastadas por una panorámica)
      const fillWithout = (containerWidth - gap * (current.length - 1)) / aspectSum
      if (fillWithout <= maxHeight && Math.abs(fillWithout - targetHeight) < Math.abs(fillWith - targetHeight)) {
        close(fillWithout, true)
      }
    }
    current.push(index)
    aspectSum += aspect
    const fillHeight = (containerWidth - gap * (current.length - 1)) / aspectSum
    if (fillHeight <= targetHeight) close(fillHeight, true)
  })
  if (current.length) close(targetHeight, false)
  return rows
}
