import { describe, expect, it } from 'vitest'

import { type ItemBox, pickInsertion } from '../drop-position'

/** `count` 30px items per line, `perLine` to a line, lines 34px apart. */
const grid = (count: number, perLine = count): ItemBox<string>[] =>
  Array.from({ length: count }, (_, index) => {
    const left = (index % perLine) * 30
    const top = Math.floor(index / perLine) * 34
    return { id: `i${index}`, left, right: left + 30, top, bottom: top + 30 }
  })

describe('pickInsertion', () => {
  it('aims at the gap nearest the pointer on the row', () => {
    const items = grid(4)
    expect(pickInsertion(items, 5, 15)).toBe('i0')
    expect(pickInsertion(items, 20, 15)).toBe('i1')
    expect(pickInsertion(items, 75, 15)).toBe('i3')
    expect(pickInsertion(items, 200, 15)).toBeNull()
  })

  it('follows x when the pointer is above or below the row', () => {
    const items = grid(4)
    expect(pickInsertion(items, 40, -200)).toBe('i1')
    expect(pickInsertion(items, 40, 500)).toBe('i1')
    expect(pickInsertion(items, -50, 500)).toBe('i0')
  })

  it('picks the nearest line of a wrapped row', () => {
    const items = grid(6, 3)
    expect(pickInsertion(items, 40, 50)).toBe('i4')
    // past the end of the first line: before the first item of the next one
    expect(pickInsertion(items, 200, 10)).toBe('i3')
    expect(pickInsertion(items, 200, 300)).toBeNull()
  })

  it('returns the end for an empty zone', () => {
    expect(pickInsertion([], 10, 10)).toBeNull()
  })
})
