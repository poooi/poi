import { describe, expect, it } from 'vitest'

import {
  arrangeControlBar,
  CHEVRON,
  DEFAULT_CONTROL_LAYOUT,
  moveControlItem,
  normalizeControlLayout,
  placementOf,
  setControlPlacement,
  setAlternateMode,
  shiftControlItem,
} from '../control-layout'

describe('normalizeControlLayout', () => {
  it('returns the default layout when nothing is stored', () => {
    expect(normalizeControlLayout(undefined)).toEqual(DEFAULT_CONTROL_LAYOUT)
    expect(normalizeControlLayout('garbage')).toEqual(DEFAULT_CONTROL_LAYOUT)
  })

  it('falls back to the default order when none is stored', () => {
    expect(normalizeControlLayout({})).toEqual(DEFAULT_CONTROL_LAYOUT)
    expect(normalizeControlLayout({ order: [], hidden: ['teleport'] })).toEqual(
      DEFAULT_CONTROL_LAYOUT,
    )
    // a stored alternate choice still applies on top of the default order
    expect(normalizeControlLayout({ alternate: { screenshot: 'separate' } })).toEqual({
      ...DEFAULT_CONTROL_LAYOUT,
      alternate: { screenshot: 'separate' },
    })
  })

  it('keeps the stored order and puts missing actions on their default side', () => {
    const layout = normalizeControlLayout({
      order: ['refresh', 'chevron', 'devtools'],
      hidden: ['volume'],
      alternate: { refresh: 'contextmenu', volume: 'separate', adjust: 'popup', devtools: 'x' },
    })
    expect(layout.order).toEqual([
      'refresh',
      'screenshot',
      CHEVRON,
      'devtools',
      'cacheDir',
      'screenshotDir',
      'adjust',
      'lock',
    ])
    expect(layout.hidden).toEqual(['volume'])
    // volume has no alternate; popup is the default and is not stored; unknown modes drop
    expect(layout.alternate).toEqual({ refresh: 'contextmenu' })
  })

  it('drops unknown and repeated items and adds a missing chevron at the end of the row', () => {
    const layout = normalizeControlLayout({
      order: ['teleport', 'lock', 'lock', null],
      hidden: ['lock', 'chevron', 'devtools'],
    })
    expect(layout.order.slice(0, 4)).toEqual(['lock', 'screenshot', 'volume', CHEVRON])
    expect(layout.hidden).toEqual(['devtools'])
    expect(layout.order).toHaveLength(8)
  })
})

describe('editing', () => {
  it('derives placement from the chevron', () => {
    expect(placementOf(DEFAULT_CONTROL_LAYOUT, 'volume')).toBe('bar')
    expect(placementOf(DEFAULT_CONTROL_LAYOUT, 'cacheDir')).toBe('drawer')
    const hidden = moveControlItem(DEFAULT_CONTROL_LAYOUT, 'cacheDir', 'hidden')
    expect(placementOf(hidden, 'cacheDir')).toBe('hidden')
  })

  it('moves the chevron to change where the drawer starts', () => {
    const layout = moveControlItem(DEFAULT_CONTROL_LAYOUT, CHEVRON, 'order', 'screenshot')
    expect(placementOf(layout, 'devtools')).toBe('bar')
    expect(placementOf(layout, 'screenshot')).toBe('drawer')
    // the chevron cannot be hidden
    expect(moveControlItem(layout, CHEVRON, 'hidden')).toBe(layout)
  })

  it('sets a placement next to the chevron', () => {
    const layout = setControlPlacement(DEFAULT_CONTROL_LAYOUT, 'refresh', 'bar')
    expect(layout.order.slice(0, 5)).toEqual([
      'devtools',
      'screenshot',
      'volume',
      'refresh',
      CHEVRON,
    ])
    const back = setControlPlacement(layout, 'refresh', 'drawer')
    expect(back.order[back.order.length - 1]).toBe('refresh')
  })

  it('shifts within a zone and stops at its ends', () => {
    const layout = shiftControlItem(DEFAULT_CONTROL_LAYOUT, 'volume', 1)
    expect(layout.order.slice(2, 4)).toEqual([CHEVRON, 'volume'])
    expect(shiftControlItem(DEFAULT_CONTROL_LAYOUT, 'devtools', -1)).toBe(DEFAULT_CONTROL_LAYOUT)
  })
})

describe('arrangeControlBar', () => {
  it('matches the classic bar by default', () => {
    const { pinned, drawer } = arrangeControlBar(DEFAULT_CONTROL_LAYOUT)
    expect(pinned.map((slot) => slot.id)).toEqual(['devtools', 'screenshot', 'volume'])
    expect(drawer.map((slot) => slot.id)).toEqual([
      'cacheDir',
      'screenshotDir',
      'adjust',
      'lock',
      'refresh',
    ])
    expect(pinned[0].withAlternate).toBe(true)
    expect(pinned[2].withAlternate).toBe(false)
  })

  it('separates alternates and leaves hidden actions out', () => {
    let layout = setAlternateMode(DEFAULT_CONTROL_LAYOUT, 'screenshot', 'separate')
    layout = setAlternateMode(layout, 'devtools', 'contextmenu')
    layout = moveControlItem(layout, 'volume', 'hidden')
    layout = moveControlItem(layout, CHEVRON, 'order')
    const { pinned, drawer } = arrangeControlBar(layout)
    expect(drawer).toEqual([])
    expect(pinned.slice(0, 3)).toEqual([
      // right click only: no popup
      { id: 'devtools', kind: 'main', withAlternate: false },
      { id: 'screenshot', kind: 'main', withAlternate: false },
      { id: 'screenshot', kind: 'alternate', withAlternate: false },
    ])
    expect(pinned.some((slot) => slot.id === 'volume')).toBe(false)
  })
})

describe('setAlternateMode', () => {
  it('stores only modes other than popup', () => {
    const layout = setAlternateMode(DEFAULT_CONTROL_LAYOUT, 'refresh', 'contextmenu')
    expect(layout.alternate).toEqual({ refresh: 'contextmenu' })
    expect(setAlternateMode(layout, 'refresh', 'popup').alternate).toEqual({})
  })
})
