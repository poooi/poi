export interface ItemBox<Id> {
  id: Id
  left: number
  right: number
  top: number
  bottom: number
}

/**
 * Where a dragged item lands among `items` (in order, possibly wrapped onto several lines)
 * for a pointer at (x, y): the id to insert before, or null for the end. The pointer does not
 * need to be over the items: the line is the one nearest to y, and the gap within it follows
 * x alone, so a drag that strays above or below the row still aims by its x position.
 */
export const pickInsertion = <Id>(
  items: readonly ItemBox<Id>[],
  x: number,
  y: number,
): Id | null => {
  if (items.length === 0) return null
  // group into lines: an item starting at or below the previous one's bottom opens a new line
  const lines: { start: number; end: number; top: number; bottom: number }[] = []
  items.forEach((item, index) => {
    const line = lines[lines.length - 1]
    if (line && item.top < line.bottom) {
      line.end = index
      line.top = Math.min(line.top, item.top)
      line.bottom = Math.max(line.bottom, item.bottom)
    } else {
      lines.push({ start: index, end: index, top: item.top, bottom: item.bottom })
    }
  })
  const distance = (line: (typeof lines)[number]) =>
    y < line.top ? line.top - y : y > line.bottom ? y - line.bottom : 0
  const line = lines.reduce((best, next) => (distance(next) < distance(best) ? next : best))
  for (let index = line.start; index <= line.end; index++) {
    const item = items[index]
    if (x < (item.left + item.right) / 2) return item.id
  }
  return items[line.end + 1]?.id ?? null
}

/** Vertical distance from y to a box, 0 inside it. */
export const verticalDistance = (box: { top: number; bottom: number }, y: number) =>
  y < box.top ? box.top - y : y > box.bottom ? y - box.bottom : 0
