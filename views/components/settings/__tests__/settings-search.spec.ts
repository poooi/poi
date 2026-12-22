import defaultConfig from 'lib/default-config'
import { cloneDeep, has, set } from 'lodash'
import { describe, expect, it } from 'vitest'

import enSetting from '../../../../i18n/setting/en-US.json'
import { SETTINGS_TAB_IDS } from '../navigation'
import {
  filterSettingsCatalog,
  formatSettingValue,
  getEffectiveDefaultValue,
  isExcludedConfigKey,
  isSettingModified,
  parseSettingsQuery,
} from '../search-filter'
import { SETTINGS_CATALOG } from '../settings-catalog'

const OPTIONAL_CONFIG_PATHS = new Set([
  'poi.misc.language',
  'poi.misc.screenshot.path',
  'poi.appearance.background',
  'poi.appearance.enableOverviewFleetDetail',
  'poi.control',
  'proxy.pacAddr',
  'poi.network.customCertificateAuthority',
  'packageManager.mirrorName',
])

const enDict: Record<string, string> = enSetting
const translateEn = (key: string) => enDict[key] ?? key

describe('SETTINGS_CATALOG integrity', () => {
  it('maps every entry to a valid tab ID and covers all 7 settings tabs', () => {
    const validTabIds = new Set<number>(SETTINGS_TAB_IDS)
    const seenTabs = new Set<number>()
    const seenConfigNames = new Set<string>()

    for (const entry of SETTINGS_CATALOG) {
      expect(validTabIds.has(entry.tabId)).toBe(true)
      expect(entry.configName.trim().length).toBeGreaterThan(0)
      expect(entry.anchor.trim().length).toBeGreaterThan(0)
      expect(isExcludedConfigKey(entry.configName)).toBe(false)
      expect(seenConfigNames.has(entry.configName)).toBe(false)

      seenTabs.add(entry.tabId)
      seenConfigNames.add(entry.configName)
    }

    for (const tabId of SETTINGS_TAB_IDS) {
      expect(seenTabs.has(tabId)).toBe(true)
    }
  })

  it('maps every configName to a known key path in lib/default-config.ts', () => {
    for (const entry of SETTINGS_CATALOG) {
      const known =
        has(defaultConfig, entry.configName) || OPTIONAL_CONFIG_PATHS.has(entry.configName)
      expect(known, `Unknown configName in catalog: ${entry.configName}`).toBe(true)
    }
  })

  it('uses valid i18n keys (all slug keys exist in i18n/setting/en-US.json)', () => {
    for (const entry of SETTINGS_CATALOG) {
      expect(entry.tabTitleKey.trim().length).toBeGreaterThan(0)
      expect(entry.sectionKey.trim().length).toBeGreaterThan(0)
      expect(entry.labelKey.trim().length).toBeGreaterThan(0)
      for (const key of [
        entry.tabTitleKey,
        entry.sectionKey,
        entry.labelKey,
        entry.descriptionKey,
      ]) {
        if (key && /^[a-z0-9]+(?:-[a-z0-9]+)+$/.test(key)) {
          expect(enDict[key], `Missing slug i18n key in en-US.json: ${key}`).toBeTruthy()
        }
      }
    }
  })
})

describe('parseSettingsQuery', () => {
  it('parses plain queries without :changed', () => {
    expect(parseSettingsQuery('  DMM Cookie  ', false)).toEqual({
      modifiedOnly: false,
      keyword: 'dmm cookie',
    })
  })

  it('parses :changed alone and combined with keywords in any position', () => {
    expect(parseSettingsQuery(':changed', false)).toEqual({
      modifiedOnly: true,
      keyword: '',
    })
    expect(parseSettingsQuery(':CHANGED proxy', false)).toEqual({
      modifiedOnly: true,
      keyword: 'proxy',
    })
    expect(parseSettingsQuery('proxy :changed', false)).toEqual({
      modifiedOnly: true,
      keyword: 'proxy',
    })
  })

  it('combines modifiedOnlyToggle with a plain keyword', () => {
    expect(parseSettingsQuery('notification', true)).toEqual({
      modifiedOnly: true,
      keyword: 'notification',
    })
  })
})

describe('isSettingModified and default diffing', () => {
  it('produces zero false positives on a fresh defaultConfig and an empty config', () => {
    const freshDefault = cloneDeep(defaultConfig)
    for (const entry of SETTINGS_CATALOG) {
      expect(
        isSettingModified(entry, freshDefault),
        `False positive on defaultConfig: ${entry.configName}`,
      ).toBe(false)
      expect(
        isSettingModified(entry, {}),
        `False positive on empty config: ${entry.configName}`,
      ).toBe(false)
    }
  })

  it('detects changes across boolean, string, numeric, and nested object keys', () => {
    const live = cloneDeep(defaultConfig)
    set(live, 'poi.misc.dmmcookie', true)
    set(live, 'poi.appearance.theme', 'paperdark')
    set(live, 'poi.notify.volume', 0.4)
    set(live, 'poi.control', { order: ['refresh', 'chevron'], hidden: ['devtools'] })

    expect(isSettingModified({ configName: 'poi.misc.dmmcookie', defaultValue: false }, live)).toBe(
      true,
    )
    expect(
      isSettingModified({ configName: 'poi.appearance.theme', defaultValue: 'dark' }, live),
    ).toBe(true)
    expect(isSettingModified({ configName: 'poi.notify.volume', defaultValue: 0.8 }, live)).toBe(
      true,
    )
    expect(isSettingModified({ configName: 'poi.control' }, live)).toBe(true)
    expect(isSettingModified({ configName: 'poi.notify.enabled', defaultValue: true }, live)).toBe(
      false,
    )
  })

  it('normalizes platform-dependent defaults like poi.appearance.customtitlebar', () => {
    expect(
      getEffectiveDefaultValue(
        { configName: 'poi.appearance.customtitlebar' },
        { platform: 'darwin' },
      ),
    ).toBe(false)
    expect(
      getEffectiveDefaultValue(
        { configName: 'poi.appearance.customtitlebar' },
        { platform: 'win32' },
      ),
    ).toBe(true)
    expect(
      isSettingModified(
        { configName: 'poi.appearance.customtitlebar' },
        { poi: { appearance: { customtitlebar: false } } },
        { platform: 'darwin' },
      ),
    ).toBe(false)
    expect(
      isSettingModified(
        { configName: 'poi.appearance.customtitlebar' },
        { poi: { appearance: { customtitlebar: false } } },
        { platform: 'win32' },
      ),
    ).toBe(true)
  })

  it('handles optional keys and colorblindFilter null/none normalization safely', () => {
    expect(
      isSettingModified(
        { configName: 'poi.appearance.colorblindFilter', defaultValue: 'none' },
        { poi: { appearance: { colorblindFilter: 'none' } } },
      ),
    ).toBe(false)
    expect(
      isSettingModified(
        { configName: 'poi.appearance.colorblindFilter', defaultValue: 'none' },
        { poi: { appearance: { colorblindFilter: 'null' } } },
      ),
    ).toBe(false)
    expect(
      isSettingModified(
        { configName: 'poi.appearance.colorblindFilter', defaultValue: 'none' },
        { poi: { appearance: { colorblindFilter: 'protanopia' } } },
      ),
    ).toBe(true)
    expect(
      isSettingModified(
        { configName: 'poi.appearance.enableOverviewFleetDetail', defaultValue: false },
        { poi: { appearance: { enableOverviewFleetDetail: false } } },
      ),
    ).toBe(false)
    expect(isSettingModified({ configName: 'poi.control' }, { poi: { control: {} } })).toBe(false)
  })

  it('excludes internal, ephemeral, and machine-generated keys from :changed diffing', () => {
    const live = {
      poi: {
        misc: { analyticsClientId: 'generated-uuid' },
        window: { isMaximized: true, x: 100 },
        mainpanel: { layout: { sm: [] } },
        mcp: { token: 'secret-token' },
      },
    }
    expect(isSettingModified({ configName: 'poi.misc.analyticsClientId' }, live)).toBe(false)
    expect(isSettingModified({ configName: 'poi.window.isMaximized' }, live)).toBe(false)
    expect(isSettingModified({ configName: 'poi.mainpanel.layout' }, live)).toBe(false)
    expect(isSettingModified({ configName: 'poi.mcp.token' }, live)).toBe(false)
  })
})

describe('filterSettingsCatalog', () => {
  it('matches case-insensitively across label, description, section, tab, and configName', () => {
    const byLabel = filterSettingsCatalog(SETTINGS_CATALOG, {}, 'dmm cookie', false, translateEn)
    expect(byLabel.map((r) => r.entry.configName)).toContain('poi.misc.dmmcookie')

    const byDescription = filterSettingsCatalog(
      SETTINGS_CATALOG,
      {},
      'prophet plugin',
      false,
      translateEn,
    )
    expect(byDescription.map((r) => r.entry.configName)).toContain('poi.notify.enabled')

    const bySection = filterSettingsCatalog(
      SETTINGS_CATALOG,
      {},
      'pre-sortie check',
      false,
      translateEn,
    )
    expect(bySection.length).toBeGreaterThan(3)

    const byTab = filterSettingsCatalog(SETTINGS_CATALOG, {}, 'about', false, translateEn)
    expect(byTab.map((r) => r.entry.configName)).toContain('poi.update.beta')

    const byConfigKey = filterSettingsCatalog(
      SETTINGS_CATALOG,
      {},
      'packageManager.enableAutoUpdate',
      false,
      translateEn,
    )
    expect(byConfigKey.map((r) => r.entry.configName)).toEqual(['packageManager.enableAutoUpdate'])
  })

  it('filters only modified settings with :changed and supports combined keyword filtering', () => {
    const live = cloneDeep(defaultConfig)
    set(live, 'poi.misc.dmmcookie', true)
    set(live, 'proxy.use', 'http')
    set(live, 'proxy.http.port', 8080)

    const allChanged = filterSettingsCatalog(SETTINGS_CATALOG, live, ':changed', false, translateEn)
    expect(allChanged.map((r) => r.entry.configName).sort()).toEqual([
      'poi.misc.dmmcookie',
      'proxy.http.port',
      'proxy.use',
    ])

    const changedProxy = filterSettingsCatalog(
      SETTINGS_CATALOG,
      live,
      ':changed proxy',
      false,
      translateEn,
    )
    expect(changedProxy.map((r) => r.entry.configName).sort()).toEqual([
      'proxy.http.port',
      'proxy.use',
    ])

    const toggleWithKeyword = filterSettingsCatalog(
      SETTINGS_CATALOG,
      live,
      'dmm',
      true,
      translateEn,
    )
    expect(toggleWithKeyword.map((r) => r.entry.configName)).toEqual(['poi.misc.dmmcookie'])
  })

  it('masks sensitive values when formatting', () => {
    expect(formatSettingValue('s3cr3t', true)).toBe('••••••')
    expect(formatSettingValue('', true)).toBe('""')
    expect(formatSettingValue(true, false)).toBe('true')
  })
})
