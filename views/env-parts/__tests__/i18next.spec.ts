import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../config', () => ({
  config: { get: (_path: string, defaultValue: unknown) => defaultValue },
}))
vi.mock('../const', () => ({ isMain: true, ROOT: process.cwd() }))
vi.mock('../dbg', () => ({ dbg: undefined }))

describe('addResourceBundleDebounce', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.stubGlobal('window', {})
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('notifies once for a plugin that adds a bundle per locale', async () => {
    const { addResourceBundleDebounce, default: i18next } = await import('../i18next')
    const onAdded = vi.fn()
    i18next.store.on('added', onAdded)

    for (const locale of ['zh-CN', 'zh-TW', 'ja-JP', 'en-US', 'ko-KR']) {
      addResourceBundleDebounce(locale, 'poi-plugin-example', { Hello: locale }, true, true)
    }

    // The text is usable at once; only the notification waits.
    expect(i18next.t('poi-plugin-example:Hello', { lng: 'ja-JP' })).toBe('ja-JP')
    expect(onAdded).not.toHaveBeenCalled()
    vi.runAllTimers()
    expect(onAdded).toHaveBeenCalledTimes(1)
  })
})
