import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({ language: 'ja-JP' }))

vi.mock('../config', () => ({
  config: {
    get: vi.fn((key: string, fallback?: unknown) => {
      if (key === 'poi.misc.language') return state.language
      if (key === 'poi.appearance.textspacingcjk') return true
      return fallback
    }),
  },
}))

vi.mock('../const', () => ({
  ROOT: process.cwd(),
  isMain: true,
}))

vi.mock('../dbg', () => ({ dbg: undefined }))

describe('renderer translations', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.stubGlobal('window', {})
    vi.stubGlobal('navigator', { language: 'en-US' })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('loads only the active language at startup and adds another on switch', async () => {
    state.language = 'ja-JP'

    const { default: i18next } = await import('../i18next')

    expect(window.language).toBe('ja-JP')
    expect(i18next.language).toBe('ja-JP')
    expect(i18next.hasResourceBundle('ja-JP', 'main')).toBe(true)
    expect(i18next.hasResourceBundle('en-US', 'main')).toBe(false)
    expect(i18next.t('main:Overview')).toBe('一覧')

    await i18next.changeLanguage('ko-KR')

    expect(i18next.language).toBe('ko-KR')
    expect(i18next.hasResourceBundle('ko-KR', 'main')).toBe(true)
    expect(i18next.hasResourceBundle('en-US', 'main')).toBe(false)
    expect(i18next.t('main:Overview')).toBe('종합')
  })

  it('refreshes the legacy window.i18n translators after a language switch', async () => {
    state.language = 'ja-JP'

    const { default: i18next } = await import('../i18next')

    expect(window.i18n.main.fixedT('Overview')).toBe('一覧')

    await i18next.changeLanguage('zh-TW')

    expect(window.i18n.main.fixedT('Overview')).toBe('概覽')
  })

  it('runs registered plugin bundle loaders before switching', async () => {
    state.language = 'ja-JP'

    const { default: i18next, registerLanguageResourceLoader } = await import('../i18next')
    const loaded: Array<{ language: string; active: string | undefined }> = []
    registerLanguageResourceLoader((language) => {
      loaded.push({ language, active: i18next.language })
    })

    await i18next.changeLanguage('zh-CN')

    expect(loaded).toEqual([{ language: 'zh-CN', active: 'ja-JP' }])
  })

  it.each([
    ['zh-Hans', 'zh-TW', '概覽'],
    ['ja', 'ja-JP', '一覧'],
    ['ko', 'ko-KR', '종합'],
    ['fr-FR', 'en-US', 'Overview'],
  ])('falls back from unsupported %s to %s', async (requested, normalized, overview) => {
    state.language = requested

    const { default: i18next } = await import('../i18next')

    expect(window.language).toBe(normalized)
    expect(i18next.language).toBe(normalized)
    expect(i18next.hasResourceBundle(normalized, 'main')).toBe(true)
    expect(i18next.hasResourceBundle('en-US', 'main')).toBe(normalized === 'en-US')
    expect(i18next.t('main:Overview')).toBe(overview)
  })
})
