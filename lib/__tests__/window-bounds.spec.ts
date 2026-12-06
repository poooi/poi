import type { Rectangle } from 'electron'

import { describe, expect, it, vi } from 'vitest'

import {
  isPointWithinDisplay,
  normalizeWindowPosition,
  normalizeWindowRect,
} from '../window-bounds'

const rect = (x: number, y: number, width: number, height: number): Rectangle => ({
  x,
  y,
  width,
  height,
})

const display = (workArea: Rectangle) => ({ workArea })

// A laptop screen plus a taller monitor placed to the left, so the secondary
// display has a negative x origin.
const primary = rect(0, 0, 1920, 1080)
const leftDisplay = rect(-2560, -200, 2560, 1440)
const displays = [display(primary), display(leftDisplay)]

describe('isPointWithinDisplay', () => {
  it('accepts a point inside the work area', () => {
    expect(isPointWithinDisplay(100, 200, display(primary))).toBe(true)
  })

  it('accepts a point exactly on the near edge', () => {
    expect(isPointWithinDisplay(0, 0, display(primary))).toBe(true)
  })

  it('rejects a point exactly on the far edge', () => {
    expect(isPointWithinDisplay(1920, 1079, display(primary))).toBe(false)
    expect(isPointWithinDisplay(1919, 1080, display(primary))).toBe(false)
  })

  it('handles negative display coordinates', () => {
    expect(isPointWithinDisplay(-2560, -200, display(leftDisplay))).toBe(true)
    expect(isPointWithinDisplay(-1, -1, display(leftDisplay))).toBe(true)
    // Outside the left monitor's work area, though still negative.
    expect(isPointWithinDisplay(-2561, -200, display(leftDisplay))).toBe(false)
    expect(isPointWithinDisplay(-1, -1, display(primary))).toBe(false)
  })

  it('rejects missing coordinates', () => {
    expect(isPointWithinDisplay(undefined, 200, display(primary))).toBe(false)
    expect(isPointWithinDisplay(100, undefined, display(primary))).toBe(false)
  })
})

describe('normalizeWindowPosition', () => {
  it('keeps a position still visible on the primary display', () => {
    expect(normalizeWindowPosition({ x: 100, y: 200 }, displays, primary)).toEqual({
      x: 100,
      y: 200,
    })
  })

  it('keeps a position on a display with negative coordinates', () => {
    expect(normalizeWindowPosition({ x: -2000, y: -100 }, displays, primary)).toEqual({
      x: -2000,
      y: -100,
    })
  })

  it('keeps the origin of the screen when it is a valid position', () => {
    expect(normalizeWindowPosition({ x: 0, y: 0 }, displays, primary)).toEqual({ x: 0, y: 0 })
  })

  it('falls back to the primary work area when the position is off-screen', () => {
    expect(normalizeWindowPosition({ x: 5000, y: 5000 }, displays, primary)).toEqual({
      x: primary.x,
      y: primary.y,
    })
  })

  it('falls back to the primary work area when a monitor was disconnected', () => {
    // Saved while the left monitor existed, then unplugged.
    const remaining = [display(primary)]
    expect(normalizeWindowPosition({ x: -2000, y: -100 }, remaining, primary)).toEqual({
      x: primary.x,
      y: primary.y,
    })
  })

  it('falls back to the primary work area when no display is reported', () => {
    expect(normalizeWindowPosition({ x: 100, y: 200 }, [], primary)).toEqual({
      x: primary.x,
      y: primary.y,
    })
  })

  it('falls back to the primary work area when coordinates are missing', () => {
    expect(normalizeWindowPosition({}, displays, primary)).toEqual({
      x: primary.x,
      y: primary.y,
    })
    expect(normalizeWindowPosition({ x: 100 }, displays, primary)).toEqual({
      x: primary.x,
      y: primary.y,
    })
    expect(normalizeWindowPosition({ y: 200 }, displays, primary)).toEqual({
      x: primary.x,
      y: primary.y,
    })
  })
})

describe('normalizeWindowRect', () => {
  const defaultRect = { width: 1200, height: 780 }
  const environment =
    (available: ReturnType<typeof display>[] = displays, primaryWorkArea = primary) =>
    () => ({ displays: available, primaryWorkArea })

  it('returns the default geometry untouched when coordinates are missing', () => {
    expect(normalizeWindowRect(undefined, defaultRect, environment())).toEqual(defaultRect)
    expect(normalizeWindowRect({}, defaultRect, environment())).toEqual(defaultRect)
    expect(normalizeWindowRect({ x: 100 }, defaultRect, environment())).toEqual(defaultRect)
    // A saved size without a position still means "never placed": the caller's
    // default size wins, unlike a position that exists but is off-screen.
    expect(normalizeWindowRect({ width: 400, height: 300 }, defaultRect, environment())).toEqual(
      defaultRect,
    )
  })

  it('does not look up displays when coordinates are missing', () => {
    const getEnvironment = vi.fn(environment())
    expect(normalizeWindowRect({ width: 400, height: 300 }, defaultRect, getEnvironment)).toEqual(
      defaultRect,
    )
    expect(getEnvironment).not.toHaveBeenCalled()
  })

  it('resolves an off-screen fallback against the live primary work area', () => {
    // The primary monitor changed since the wrappers were loaded: the fallback
    // must use the work area reported at restore time.
    const livePrimary = rect(-2560, 0, 2560, 1440)
    const getEnvironment = vi.fn(environment([display(livePrimary)], livePrimary))
    expect(
      normalizeWindowRect(
        { x: 5000, y: 5000, width: 800, height: 600 },
        defaultRect,
        getEnvironment,
      ),
    ).toEqual({ x: livePrimary.x, y: livePrimary.y, width: 800, height: 600 })
    expect(getEnvironment).toHaveBeenCalledTimes(1)
  })

  it('keeps a visible saved rectangle', () => {
    expect(
      normalizeWindowRect({ x: 100, y: 200, width: 800, height: 600 }, defaultRect, environment()),
    ).toEqual({ x: 100, y: 200, width: 800, height: 600 })
  })

  it('keeps a saved rectangle on a display with negative coordinates', () => {
    expect(
      normalizeWindowRect(
        { x: -2000, y: -100, width: 800, height: 600 },
        defaultRect,
        environment(),
      ),
    ).toEqual({ x: -2000, y: -100, width: 800, height: 600 })
  })

  it('keeps the saved size but recenters an off-screen rectangle', () => {
    expect(
      normalizeWindowRect(
        { x: 5000, y: 5000, width: 800, height: 600 },
        defaultRect,
        environment(),
      ),
    ).toEqual({ x: primary.x, y: primary.y, width: 800, height: 600 })
  })

  it('keeps the saved size but recenters when the monitor was disconnected', () => {
    expect(
      normalizeWindowRect(
        { x: -2000, y: -100, width: 800, height: 600 },
        defaultRect,
        environment([display(primary)]),
      ),
    ).toEqual({ x: primary.x, y: primary.y, width: 800, height: 600 })
  })

  it('falls back to the default size when width or height is missing', () => {
    expect(normalizeWindowRect({ x: 100, y: 200 }, defaultRect, environment())).toEqual({
      x: 100,
      y: 200,
      width: defaultRect.width,
      height: defaultRect.height,
    })
    expect(normalizeWindowRect({ x: 100, y: 200, width: 400 }, defaultRect, environment())).toEqual(
      { x: 100, y: 200, width: 400, height: defaultRect.height },
    )
    expect(
      normalizeWindowRect({ x: 100, y: 200, height: 300 }, defaultRect, environment()),
    ).toEqual({ x: 100, y: 200, width: defaultRect.width, height: 300 })
  })
})
