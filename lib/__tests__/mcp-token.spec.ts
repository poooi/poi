import { describe, expect, it } from 'vitest'

import { generateMcpToken } from '../mcp-token'

describe('generateMcpToken', () => {
  it('makes 32 URL-safe characters', () => {
    for (let i = 0; i < 50; i++) {
      expect(generateMcpToken()).toMatch(/^[\w-]{32}$/)
    }
  })

  it('makes a different token each time', () => {
    const tokens = new Set(Array.from({ length: 100 }, generateMcpToken))
    expect(tokens.size).toBe(100)
  })
})
