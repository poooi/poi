import type { Config } from 'lib/config'

import { cloneDeep } from 'lodash'
import { DEFAULT_CONTROL_LAYOUT, setControlPlacement } from 'views/components/info/control-layout'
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
import { GENERAL_ENTRY } from '../main/schema'
import { NETWORK_ENTRY } from '../network/schema'
import { PLUGIN_ENTRY } from '../plugin/schema'
import { getSettingsSchema, settingEntryAnchor } from '../schema'
import {
  buildRuntimeDefaultBaseline,
  isEntryModified,
  querySettings,
  resolveEntryDestination,
} from '../search'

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
  'Modified only',
  'Clear search',
  'Back to results',
  'Previous result',
  'Next result',
  'No modified settings',
  'No matching settings',
  'settings-search-count',
  'settings-search-requires',
  'settings-search-blocker-banner',
  'settings-search-modified-badge',
  'settings-search-baseline-unavailable',
] as const

const hasBundleKey = (bundle: Record<string, string>, key: string, context?: string): boolean => {
  const clean = key.includes(':') ? key.slice(key.indexOf(':') + 1) : key
  if (context && `${clean}_${context}` in bundle) return true
  return clean in bundle
}

const enTranslate = makeTranslator(enSetting)
const zhTranslate = makeTranslator(zhSetting)

const freshConfig = (language = 'en-US'): Config =>
  buildRuntimeDefaultBaseline(cloneDeep(defaultConfig), {
    screenshotPath: '/default/screenshots',
    cachePath: '/default/cache',
    systemLanguage: language,
  })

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

  it('has unique entry IDs, anchors, and translated labels across platforms and locales', () => {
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

      const bossKey = tabs
        .flatMap((t) => t.sections)
        .flatMap((s) => s.entries)
        .find((e) => e.id === GENERAL_ENTRY.bossKey)
      const confirmQuit = tabs
        .flatMap((t) => t.sections)
        .flatMap((s) => s.entries)
        .find((e) => e.id === GENERAL_ENTRY.confirmQuit)
      if (platform === 'darwin') {
        expect(bossKey?.compare).toBeUndefined()
        expect(confirmQuit?.compare).toBeUndefined()
      } else {
        expect(bossKey?.compare).toBeDefined()
        expect(confirmQuit?.compare).toBeDefined()
      }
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

describe('settings search', () => {
  it('finds proxy port in en-US and 代理端口 in zh-CN without mutating config', () => {
    const tabs = getSettingsSchema('win32')
    const current = freshConfig('en-US')
    const defaults = freshConfig('en-US')
    const before = cloneDeep(current)

    const enResult = querySettings({
      tabs,
      query: 'proxy port',
      modifiedOnly: false,
      current,
      defaults,
      translate: enTranslate,
    })
    expect(enResult.hits.map((h) => h.id)).toContain(NETWORK_ENTRY.httpPort)
    expect(enResult.hits.map((h) => h.id)).toContain(NETWORK_ENTRY.socks5Port)

    const zhResult = querySettings({
      tabs,
      query: '代理端口',
      modifiedOnly: false,
      current,
      defaults,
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

    // Plain word "port" must not match mid-word inside "poi.misc.exceptionReporting".
    const portResult = querySettings({
      tabs,
      query: 'port',
      modifiedOnly: false,
      current,
      defaults,
      translate: enTranslate,
    })
    expect(portResult.hits.map((h) => h.id)).not.toContain(ADVANCED_ENTRY.exceptionReporting)

    // Explicit dotted config path still matches as a secondary search term.
    const pathResult = querySettings({
      tabs,
      query: 'poi.misc.exceptionReporting',
      modifiedOnly: false,
      current,
      defaults,
      translate: enTranslate,
    })
    expect(pathResult.hits.map((h) => h.id)).toEqual([ADVANCED_ENTRY.exceptionReporting])
  })

  it('keeps collapsed plugin options active and carries openPanel metadata', () => {
    const tabs = getSettingsSchema('win32')
    const current = freshConfig()
    const dest = resolveEntryDestination(tabs, PLUGIN_ENTRY.npmMirror, current)
    expect(dest?.isBlocked).toBe(false)
    expect(dest?.openPanel).toBe('plugin-options')
  })
})

describe('modified-only rules', () => {
  const tabs = getSettingsSchema('win32')

  const getModifiedIds = (current: Config, defaults: Config) => {
    const result = querySettings({
      tabs,
      query: '',
      modifiedOnly: true,
      current,
      defaults,
      translate: enTranslate,
    })
    expect(result.modifiedCount).toBe(result.hits.length)
    return result.hits.map((h) => h.id)
  }

  it('reports zero changes on a fresh install', () => {
    const defaults = freshConfig('en-US')
    const current = freshConfig('en-US')
    expect(getModifiedIds(current, defaults)).toEqual([])
  })

  it('handles all four game positions as a single entry and ignores position while not docked', () => {
    const defaults = freshConfig()
    for (const [mode, reverse] of [
      ['vertical', false],
      ['vertical', true],
      ['horizontal', true],
    ] as const) {
      const current = freshConfig()
      current.poi.layout.mode = mode
      current.poi.layout.reverse = reverse
      expect(getModifiedIds(current, defaults)).toEqual([DISPLAY_ENTRY.gamePosition])
    }

    // Switching from top to Separate leaves mode='vertical'; only windowMode should be modified.
    const separate = freshConfig()
    separate.poi.layout.mode = 'vertical'
    separate.poi.layout.isolate = true
    expect(getModifiedIds(separate, defaults)).toEqual([DISPLAY_ENTRY.windowMode])
  })

  it('ignores leftover tabarea.vertical when Single is selected', () => {
    const defaults = freshConfig()
    const singleAfterStacked = freshConfig()
    singleAfterStacked.poi.tabarea.double = false
    singleAfterStacked.poi.tabarea.vertical = true
    expect(getModifiedIds(singleAfterStacked, defaults)).toEqual([])

    const stacked = freshConfig()
    stacked.poi.tabarea.double = true
    stacked.poi.tabarea.vertical = true
    expect(getModifiedIds(stacked, defaults)).toEqual([DISPLAY_ENTRY.tabArea])
  })

  it('checks resolution against the active window mode keys', () => {
    const defaults = freshConfig()
    const docked = freshConfig()
    docked.poi.webview.width = 800
    expect(getModifiedIds(docked, defaults)).toEqual([DISPLAY_ENTRY.resolutionWidth])

    const isolated = freshConfig()
    isolated.poi.layout.isolate = true
    isolated.poi.webview.windowWidth = 960
    expect(getModifiedIds(isolated, defaults)).toEqual([
      DISPLAY_ENTRY.windowMode,
      DISPLAY_ENTRY.resolutionWidth,
    ])
  })

  it('treats Reset control bar (explicit DEFAULT_CONTROL_LAYOUT) as unmodified', () => {
    const defaults = freshConfig()
    const current = freshConfig()
    current.poi.control = {
      order: [...DEFAULT_CONTROL_LAYOUT.order],
      hidden: [...DEFAULT_CONTROL_LAYOUT.hidden],
      alternate: { ...DEFAULT_CONTROL_LAYOUT.alternate },
    }
    expect(getModifiedIds(current, defaults)).toEqual([])

    const moved = setControlPlacement(DEFAULT_CONTROL_LAYOUT, 'refresh', 'hidden')
    current.poi.control = {
      order: [...moved.order],
      hidden: [...moved.hidden],
      alternate: { ...moved.alternate },
    }
    expect(getModifiedIds(current, defaults)).toEqual([DISPLAY_ENTRY.controlBar])
  })

  it('normalizes legacy colorblindFilter null to none on both sides', () => {
    const defaults = freshConfig()
    const current = freshConfig()
    defaults.poi.appearance.colorblindFilter = 'null'
    current.poi.appearance.colorblindFilter = 'none'
    expect(getModifiedIds(current, defaults)).toEqual([])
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

  it('keeps MCP permissions independently active when MCP server is disabled', () => {
    const defaults = freshConfig()
    const current = freshConfig()
    current.poi.mcp.enabled = false
    current.poi.mcp.port = 19999
    current.poi.mcp.allow.screenshot = true

    const modified = getModifiedIds(current, defaults)
    expect(modified).not.toContain(ADVANCED_ENTRY.mcpPort)
    expect(modified).toContain(ADVANCED_ENTRY.mcpAllowScreenshot)
  })

  it('detects persisted language override against system default after restart', () => {
    const defaults = freshConfig('en-US')
    const current = freshConfig('en-US')
    current.poi.misc.language = 'ja-JP'
    expect(getModifiedIds(current, defaults)).toEqual([GENERAL_ENTRY.language])
  })

  it('disables comparison without reporting zero changes when baseline fails', () => {
    const current = freshConfig()
    const textResult = querySettings({
      tabs,
      query: 'proxy port',
      modifiedOnly: false,
      current,
      defaults: null,
      translate: enTranslate,
    })
    expect(textResult.baselineUnavailable).toBe(true)
    expect(textResult.modifiedCount).toBeNull()
    expect(textResult.hits.map((h) => h.id)).toContain(NETWORK_ENTRY.httpPort)

    const modResult = querySettings({
      tabs,
      query: '',
      modifiedOnly: true,
      current,
      defaults: null,
      translate: enTranslate,
    })
    expect(modResult.baselineUnavailable).toBe(true)
    expect(modResult.modifiedCount).toBeNull()
    expect(modResult.hits).toEqual([])
  })

  it('never leaks or infers modification status of passwords or tokens', () => {
    const defaults = freshConfig()
    const current = freshConfig()
    current.proxy.use = 'http'
    current.proxy.http.requirePassword = true
    current.proxy.http.username = 'secret-user'
    current.proxy.http.password = 'super-secret-password-xyz'
    current.poi.mcp.enabled = true
    current.poi.mcp.token = 'mcp-secret-token-98765'

    const allEntries = tabs.flatMap((t) => t.sections).flatMap((s) => s.entries)
    for (const id of [
      NETWORK_ENTRY.httpUsername,
      NETWORK_ENTRY.httpPassword,
      ADVANCED_ENTRY.mcpToken,
    ]) {
      const entry = allEntries.find((e) => e.id === id)
      expect(entry).toBeDefined()
      expect(isEntryModified(entry!, current, defaults)).toBe(false)
    }

    const secretQuery = querySettings({
      tabs,
      query: 'super-secret-password-xyz',
      modifiedOnly: false,
      current,
      defaults,
      translate: enTranslate,
    })
    expect(secretQuery.hits).toEqual([])

    const tokenQuery = querySettings({
      tabs,
      query: 'mcp-secret-token-98765',
      modifiedOnly: false,
      current,
      defaults,
      translate: enTranslate,
    })
    expect(tokenQuery.hits).toEqual([])

    const serialized = JSON.stringify(
      querySettings({
        tabs,
        query: '',
        modifiedOnly: false,
        current,
        defaults,
        translate: enTranslate,
      }),
    )
    expect(serialized).not.toContain('super-secret-password-xyz')
    expect(serialized).not.toContain('mcp-secret-token-98765')
    expect(serialized).not.toContain('secret-user')
  })
})
