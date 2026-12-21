import { describe, expect, it } from 'vitest'

import { isTranslatorInstalled, TRANSLATOR_PACKAGE } from '../translator-status'

const translator = (
  state: 'not-installed' | 'loaded' | 'unloaded' | 'broken' | 'incompatible',
) => ({
  packageName: TRANSLATOR_PACKAGE,
  state,
})

describe('isTranslatorInstalled', () => {
  it('is false when the plugin is absent', () => {
    expect(isTranslatorInstalled(undefined)).toBe(false)
    expect(isTranslatorInstalled([])).toBe(false)
    expect(isTranslatorInstalled([{ packageName: 'poi-plugin-other', state: 'loaded' }])).toBe(
      false,
    )
    expect(isTranslatorInstalled([translator('not-installed')])).toBe(false)
  })

  // The manager loads an installed plugin's name files in every one of these states.
  it('is true in any installed state', () => {
    for (const state of ['loaded', 'unloaded', 'broken', 'incompatible'] as const) {
      expect(isTranslatorInstalled([translator(state)])).toBe(true)
    }
  })
})
