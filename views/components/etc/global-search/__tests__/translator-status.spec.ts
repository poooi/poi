import { describe, expect, it } from 'vitest'

import { TRANSLATOR_PACKAGE, translatorStatus } from '../translator-status'

const translator = (state: 'not-installed' | 'loaded' | 'broken', enabled: boolean) => ({
  packageName: TRANSLATOR_PACKAGE,
  state,
  enabled,
})

describe('translatorStatus', () => {
  it('asks for an install when the plugin is absent', () => {
    expect(translatorStatus(undefined)).toBe('install')
    expect(translatorStatus([])).toBe('install')
    expect(
      translatorStatus([{ packageName: 'poi-plugin-other', state: 'loaded', enabled: true }]),
    ).toBe('install')
    expect(translatorStatus([translator('not-installed', true)])).toBe('install')
  })

  it('asks to enable an installed plugin that is turned off', () => {
    expect(translatorStatus([translator('loaded', false)])).toBe('enable')
  })

  it('stays quiet once the plugin is on, or when it cannot help', () => {
    expect(translatorStatus([translator('loaded', true)])).toBe('ready')
    expect(translatorStatus([translator('broken', true)])).toBe('ready')
  })
})
