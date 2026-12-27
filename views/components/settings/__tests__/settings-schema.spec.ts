import type { Config } from 'lib/config'

import { cloneDeep } from 'lodash'
import { describe, expect, it, vi } from 'vitest'

import enSetting from '../../../../i18n/setting/en-US.json'
import jaSetting from '../../../../i18n/setting/ja-JP.json'
import koSetting from '../../../../i18n/setting/ko-KR.json'
import zhSetting from '../../../../i18n/setting/zh-CN.json'
import zhTwSetting from '../../../../i18n/setting/zh-TW.json'
import defaultConfig from '../../../../lib/default-config'
import { ADVANCED_ENTRY } from '../advanced/schema'
import { DISPLAY_ENTRY } from '../display/schema'
import { GAMING_ENTRY } from '../gaming/schema'
import { NETWORK_ENTRY } from '../network/schema'
import { PLUGIN_ENTRY } from '../plugin/schema'
import { getSettingsSchema, settingEntryAnchor } from '../schema'
import { querySettings, resolveEntryDestination } from '../search'

const makeTranslator = (bundle: Record<string, string>) => {
  return (key: string, options?: { context?: string }): string => {
    const clean = key.includes(':') ? key.slice(key.indexOf(':') + 1) : key
    if (options?.context) {
      const ctxKey = `${clean}_${options.context}`
      if (ctxKey in bundle) return bundle[ctxKey]
    }
    return bundle[clean] ?? clean
  }
}

const SETTING_BUNDLES: ReadonlyArray<{ locale: string; bundle: Record<string, string> }> = [
  { locale: 'en-US', bundle: enSetting },
  { locale: 'zh-CN', bundle: zhSetting },
  { locale: 'zh-TW', bundle: zhTwSetting },
  { locale: 'ja-JP', bundle: jaSetting },
  { locale: 'ko-KR', bundle: koSetting },
]

const SEARCH_UI_KEYS = [
  'Search settings',
  'Clear search',
  'Back to results',
  'Previous result',
  'Next result',
  'No matching settings',
  'settings-search-count',
  'settings-search-requires',
  'settings-search-blocker-banner',
] as const

const hasBundleKey = (bundle: Record<string, string>, key: string, context?: string): boolean => {
  const clean = key.includes(':') ? key.slice(key.indexOf(':') + 1) : key
  if (context && `${clean}_${context}` in bundle) return true
  return clean in bundle
}

const enTranslate = makeTranslator(enSetting)
const zhTranslate = makeTranslator(zhSetting)

const freshConfig = (): Config => cloneDeep(defaultConfig)

describe('settings schema cold import & integrity', () => {
  it('loads all 7 schemas and search engine without React, Electron, i18next, page modules, or plugin manager', async () => {
    vi.resetModules()
    const loaded: string[] = []
    vi.doMock('react', () => {
      loaded.push('react')
      throw new Error('react must not be imported by settings schemas')
    })
    vi.doMock('electron', () => {
      loaded.push('electron')
      throw new Error('electron must not be imported by settings schemas')
    })
    vi.doMock('@electron/remote', () => {
      loaded.push('@electron/remote')
      throw new Error('@electron/remote must not be imported by settings schemas')
    })
    vi.doMock('views/env-parts/i18next', () => {
      loaded.push('i18next')
      throw new Error('i18next must not be imported by settings schemas')
    })
    vi.doMock('views/services/plugin-manager', () => {
      loaded.push('plugin-manager')
      throw new Error('plugin-manager must not be imported by settings schemas')
    })

    const { getSettingsSchema: coldGetSchema } = await import('../schema')
    const { querySettings: coldQuery } = await import('../search')
    const tabs = coldGetSchema('win32')
    expect(tabs).toHaveLength(7)
    expect(typeof coldQuery).toBe('function')
    expect(loaded).toEqual([])

    vi.doUnmock('react')
    vi.doUnmock('electron')
    vi.doUnmock('@electron/remote')
    vi.doUnmock('views/env-parts/i18next')
    vi.doUnmock('views/services/plugin-manager')
  })

  it('has unique entry IDs, anchors, platform filtering, and valid translations', () => {
    for (const platform of ['win32', 'darwin', 'linux'] as const) {
      const tabs = getSettingsSchema(platform)
      const ids = new Set<string>()
      const anchors = new Set<string>()

      for (const tab of tabs) {
        expect(
          hasBundleKey(zhSetting, tab.title, 'tab'),
          `missing zh-CN key for tab ${tab.title}`,
        ).toBe(true)

        for (const section of tab.sections) {
          expect(
            hasBundleKey(zhSetting, section.title),
            `missing zh-CN key for section ${section.title}`,
          ).toBe(true)

          for (const entry of section.entries) {
            expect(ids.has(entry.id), `duplicate id ${entry.id} on ${platform}`).toBe(false)
            ids.add(entry.id)

            const anchor = settingEntryAnchor(entry.id, entry.anchor)
            expect(anchors.has(anchor), `duplicate anchor ${anchor} on ${platform}`).toBe(false)
            anchors.add(anchor)

            expect(
              hasBundleKey(zhSetting, entry.label),
              `missing zh-CN key for entry ${entry.id} label "${entry.label}"`,
            ).toBe(true)

            if (entry.blockedBy) {
              // Ensure blocker IDs returned at defaults exist in the schema.
              const blocker = entry.blockedBy(freshConfig())
              if (blocker) {
                expect(
                  tabs.some((t) => t.sections.some((s) => s.entries.some((e) => e.id === blocker))),
                ).toBe(true)
              }
            }
          }
        }
      }

      const shortcutEntry = tabs
        .flatMap((t) => t.sections)
        .flatMap((s) => s.entries)
        .find((e) => e.id === ADVANCED_ENTRY.startupShortcut)
      expect(Boolean(shortcutEntry)).toBe(platform === 'win32')

      const bgEntry = tabs
        .flatMap((t) => t.sections)
        .flatMap((s) => s.entries)
        .find((e) => e.id === DISPLAY_ENTRY.background)
      expect(Boolean(bgEntry?.options && '1' in bgEntry.options)).toBe(platform !== 'linux')
    }
  })

  it('defines all settings search UI keys in every locale bundle', () => {
    for (const { locale, bundle } of SETTING_BUNDLES) {
      for (const key of SEARCH_UI_KEYS) {
        expect(bundle[key], `missing ${locale} key "${key}"`).toBeTypeOf('string')
        expect(bundle[key]?.trim().length, `empty ${locale} key "${key}"`).toBeGreaterThan(0)
      }
    }
  })
})

describe('settings search & prerequisite navigation', () => {
  const tabs = getSettingsSchema('win32')

  it('returns no hits for an empty query', () => {
    const result = querySettings({
      tabs,
      query: '   ',
      current: freshConfig(),
      translate: enTranslate,
    })
    expect(result.hits).toEqual([])
  })

  it('finds proxy port in en-US and 代理端口 in zh-CN without mutating config', () => {
    const current = freshConfig()
    const before = cloneDeep(current)

    const enResult = querySettings({
      tabs,
      query: 'proxy port',
      current,
      translate: enTranslate,
    })
    expect(enResult.hits.map((h) => h.id)).toContain(NETWORK_ENTRY.httpPort)
    expect(enResult.hits.map((h) => h.id)).toContain(NETWORK_ENTRY.socks5Port)

    const zhResult = querySettings({
      tabs,
      query: '代理端口',
      current,
      translate: zhTranslate,
    })
    expect(zhResult.hits.map((h) => h.id)).toContain(NETWORK_ENTRY.httpPort)
    expect(zhResult.hits.map((h) => h.id)).toContain(NETWORK_ENTRY.socks5Port)
    expect(current).toEqual(before)

    // Blocked SOCKS5 port resolves to proxy type when proxy.use is 'none'.
    const dest = resolveEntryDestination(tabs, NETWORK_ENTRY.socks5Port, current)
    expect(dest?.isBlocked).toBe(true)
    expect(dest?.targetEntry.id).toBe(NETWORK_ENTRY.proxyType)

    // Switching proxy mode to socks5 makes the port directly reachable.
    current.proxy.use = 'socks5'
    const unblocked = resolveEntryDestination(tabs, NETWORK_ENTRY.socks5Port, current)
    expect(unblocked?.isBlocked).toBe(false)
    expect(unblocked?.targetEntry.id).toBe(NETWORK_ENTRY.socks5Port)
  })

  it('keeps collapsed plugin options active and carries openPanel metadata', () => {
    const dest = resolveEntryDestination(tabs, PLUGIN_ENTRY.npmMirror, freshConfig())
    expect(dest?.isBlocked).toBe(false)
    expect(dest?.openPanel).toBe('plugin-options')
  })

  it('matches notification prerequisite chains including battle-end exception', () => {
    const allEntries = tabs.flatMap((t) => t.sections).flatMap((s) => s.entries)
    const byId = (id: string) => {
      const found = allEntries.find((e) => e.id === id)
      if (!found) throw new Error(`missing entry ${id}`)
      return found
    }

    const masterOff = freshConfig()
    masterOff.poi.notify.enabled = false
    masterOff.poi.notify.expedition.enabled = false
    expect(byId(GAMING_ENTRY.notifyExpeditionValue).blockedBy?.(masterOff)).toBe(
      GAMING_ENTRY.notifications,
    )
    // Battle-end options follow ONLY battleEnd.enabled per existing control behavior.
    expect(byId(GAMING_ENTRY.notifyBattleEndBackground).blockedBy?.(masterOff)).toBeUndefined()
    expect(byId(GAMING_ENTRY.notifyBattleEndMuted).blockedBy?.(masterOff)).toBeUndefined()

    masterOff.poi.notify.battleEnd.enabled = false
    expect(byId(GAMING_ENTRY.notifyBattleEndBackground).blockedBy?.(masterOff)).toBe(
      GAMING_ENTRY.notifyBattleEnd,
    )
    expect(byId(GAMING_ENTRY.notifyBattleEndMuted).blockedBy?.(masterOff)).toBe(
      GAMING_ENTRY.notifyBattleEnd,
    )

    const masterOnExpOff = freshConfig()
    masterOnExpOff.poi.notify.expedition.enabled = false
    expect(byId(GAMING_ENTRY.notifyExpeditionValue).blockedBy?.(masterOnExpOff)).toBe(
      GAMING_ENTRY.notifyExpedition,
    )
  })

  it('blocks MCP port when disabled while keeping MCP permissions reachable', () => {
    const current = freshConfig()
    current.poi.mcp.enabled = false

    const portDest = resolveEntryDestination(tabs, ADVANCED_ENTRY.mcpPort, current)
    expect(portDest?.isBlocked).toBe(true)
    expect(portDest?.targetEntry.id).toBe(ADVANCED_ENTRY.mcpEnabled)

    const allowDest = resolveEntryDestination(tabs, ADVANCED_ENTRY.mcpAllowScreenshot, current)
    expect(allowDest?.isBlocked).toBe(false)
  })

  it('never leaks password or token values into search results', () => {
    const current = freshConfig()
    current.proxy.use = 'http'
    current.proxy.http.requirePassword = true
    current.proxy.http.username = 'secret-user'
    current.proxy.http.password = 'super-secret-password-xyz'
    current.poi.mcp.enabled = true
    current.poi.mcp.token = 'mcp-secret-token-98765'

    expect(
      querySettings({
        tabs,
        query: 'super-secret-password-xyz',
        current,
        translate: enTranslate,
      }).hits,
    ).toEqual([])
    expect(
      querySettings({
        tabs,
        query: 'mcp-secret-token-98765',
        current,
        translate: enTranslate,
      }).hits,
    ).toEqual([])

    const serialized = JSON.stringify(
      querySettings({
        tabs,
        query: 'proxy',
        current,
        translate: enTranslate,
      }),
    )
    expect(serialized).not.toContain('super-secret-password-xyz')
    expect(serialized).not.toContain('mcp-secret-token-98765')
    expect(serialized).not.toContain('secret-user')
  })
})
