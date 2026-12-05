import { describe, expect, it } from 'vitest'

import { rgba } from '../color'

describe('rgba', () => {
  it('delegates color parsing and alpha replacement to CSS', () => {
    // The browser resolves these to the same rendered colors polished's
    // rgba(color, alpha) produced; see the PR evidence for computed styles.
    expect(rgba('#137CBD', 0.25)).toBe('rgb(from #137CBD r g b / 0.25)')
    expect(rgba('#137CBD80', 0.75)).toBe('rgb(from #137CBD80 r g b / 0.75)')
    expect(rgba('rgb(1, 2, 3)', 0.25)).toBe('rgb(from rgb(1, 2, 3) r g b / 0.25)')
    expect(rgba('hsl(120, 100%, 25%)', 0.25)).toBe('rgb(from hsl(120, 100%, 25%) r g b / 0.25)')
    expect(rgba('red', 0.25)).toBe('rgb(from red r g b / 0.25)')
    expect(rgba('rgba(0, 0, 0, 0)', 0.25)).toBe('rgb(from rgba(0, 0, 0, 0) r g b / 0.25)')
  })
})
