import { describe, expect, it } from 'vitest'

import constant from '../constant'

describe('constant data', () => {
  it('ships the thanks-to entries the About pane renders', () => {
    expect(constant.thanksTo).toHaveLength(6)

    for (const entry of constant.thanksTo) {
      expect(entry).toMatchObject({
        name: expect.any(String),
        link: expect.any(String),
        avatar: expect.any(String),
        description: expect.any(String),
      })
    }
  })
})
