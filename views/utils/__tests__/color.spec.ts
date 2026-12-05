import { describe, expect, it } from 'vitest'

import { rgba } from '../color'

describe('rgba', () => {
  it('keeps the polished output for the Blueprint palette', () => {
    expect(rgba('#137CBD', 0.25)).toBe('rgba(19,124,189,0.25)')
    expect(rgba('#137CBD', 0.75)).toBe('rgba(19,124,189,0.75)')
  })

  it('expands shorthand and ignores an existing alpha channel', () => {
    expect(rgba('#fff', 0.25)).toBe('rgba(255,255,255,0.25)')
    expect(rgba('#abcd', 0.5)).toBe('rgba(170,187,204,0.5)')
    expect(rgba('#11223344', 0.2)).toBe('rgba(17,34,51,0.2)')
  })

  it('accepts rgb() and rgba() theme overrides', () => {
    expect(rgba('rgb(1, 2, 3)', 0.25)).toBe('rgba(1,2,3,0.25)')
    expect(rgba('rgba(1 2 3 / 0.5)', 0.25)).toBe('rgba(1,2,3,0.25)')
  })

  it('rejects unsupported colors instead of emitting invalid CSS', () => {
    expect(() => rgba('transparent', 0.25)).toThrow('Unsupported color: transparent')
  })
})
