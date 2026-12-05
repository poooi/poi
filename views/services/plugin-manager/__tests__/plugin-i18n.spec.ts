import fs from 'fs-extra'
import os from 'os'
import path from 'path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { Plugin } from '../types'

const state = vi.hoisted(() => ({
  language: 'ja-JP',
  resources: new Map<string, Record<string, string>>(),
  globalNamespaces: [] as string[],
  languageLoader: undefined as ((language: string) => void) | undefined,
}))

vi.mock('views/env-parts/i18next', () => {
  const bundle = (language: string, namespace: string) =>
    state.resources.get(`${language}:${namespace}`) ?? {}

  return {
    default: {
      language: state.language,
      resolvedLanguage: state.language,
      t: (key: string) => {
        const separator = key.indexOf(':')
        const namespace = key.slice(0, separator)
        const name = key.slice(separator + 1)
        return bundle(state.language, namespace)[name] ?? key
      },
      getFixedT: (language: string, namespace: string) => (key: string) =>
        bundle(language, namespace)[key] ?? key,
    },
    addGlobalI18n: vi.fn((namespace: string) => {
      state.globalNamespaces.push(namespace)
    }),
    addResourceBundleDebounce: vi.fn(
      (language: string, namespace: string, resources: Record<string, string>) => {
        state.resources.set(`${language}:${namespace}`, resources)
      },
    ),
    registerLanguageResourceLoader: vi.fn((loader: (language: string) => void) => {
      state.languageLoader = loader
    }),
  }
})

vi.mock('views/utils/tools', async () => {
  const actual = await vi.importActual<typeof fs>('fs-extra')
  return {
    readI18nResources: (filePath: string) => {
      try {
        return actual.readJsonSync(filePath)
      } catch {
        return {}
      }
    },
  }
})

const makePlugin = (pluginPath: string, overrides: Partial<Plugin> = {}): Plugin => ({
  packageData: { name: 'poi-plugin-a', version: '1.0.0' },
  packageName: 'poi-plugin-a',
  name: 'My Plugin',
  id: 'poi-plugin-a',
  author: 'test',
  link: 'https://example.test',
  description: 'A plugin description',
  pluginPath,
  icon: 'fa/th-large',
  version: '1.0.0',
  latestVersion: '1.0.0',
  earliestCompatibleMain: '0.0.0',
  lastApiVer: '1.0.0',
  priority: 10000,
  enabled: true,
  isExtra: false,
  isInstalled: true,
  isUpdating: false,
  needRollback: false,
  isOutdated: false,
  displayIcon: null,
  displayName: 'My Plugin',
  timestamp: 1,
  i18nDir: 'i18n',
  ...overrides,
})

describe('plugin translations', () => {
  let root: string

  beforeEach(async () => {
    root = await fs.mkdtemp(path.join(os.tmpdir(), 'poi-plugin-i18n-'))
    await fs.ensureDir(path.join(root, 'i18n'))
    state.language = 'ja-JP'
    state.resources.clear()
    state.globalNamespaces = []
    state.languageLoader = undefined
    vi.resetModules()
  })

  afterEach(async () => {
    await fs.remove(root)
  })

  it('loads only the active language and translates the plugin metadata', async () => {
    await fs.writeJson(path.join(root, 'i18n', 'ja-JP.json'), {
      'My Plugin': '私のプラグイン',
      'A plugin description': 'プラグインの説明',
    })
    await fs.writeJson(path.join(root, 'i18n', 'en-US.json'), {
      'My Plugin': 'My Plugin',
      'A plugin description': 'A plugin description',
    })

    const { updateI18n } = await import('../plugin-i18n')
    const plugin = updateI18n(makePlugin(root))

    expect(state.resources.has('ja-JP:poi-plugin-a')).toBe(true)
    expect(state.resources.has('en-US:poi-plugin-a')).toBe(false)
    expect(state.globalNamespaces).toEqual(['poi-plugin-a'])
    expect(plugin.name).toBe('私のプラグイン')
    expect(plugin.description).toBe('プラグインの説明')
  })

  it('keeps both the active language and English for the resources namespace', async () => {
    await fs.writeJson(path.join(root, 'i18n', 'ja-JP.json'), {
      Ship: '秋月',
    })
    await fs.writeJson(path.join(root, 'i18n', 'en-US.json'), {
      Ship: 'Akizuki',
    })

    const { updateI18n } = await import('../plugin-i18n')
    const plugin = updateI18n(
      makePlugin(root, {
        packageName: 'poi-plugin-translator',
        id: 'resources',
        name: 'Ship',
        description: 'Ship names',
      }),
    )

    expect(state.resources.get('ja-JP:resources')).toEqual({ Ship: '秋月' })
    expect(state.resources.get('en-US:resources')).toEqual({ Ship: 'Akizuki' })
    expect(plugin.name).toBe('秋月')
  })

  it('loads the newly selected language for every discovered plugin', async () => {
    await fs.writeJson(path.join(root, 'i18n', 'ja-JP.json'), { 'My Plugin': '私のプラグイン' })
    await fs.writeJson(path.join(root, 'i18n', 'ko-KR.json'), { 'My Plugin': '내 플러그인' })
    await fs.writeJson(path.join(root, 'i18n', 'en-US.json'), { 'My Plugin': 'My Plugin' })

    const { updateI18n } = await import('../plugin-i18n')
    updateI18n(makePlugin(root))

    expect(state.languageLoader).toBeTypeOf('function')
    state.languageLoader?.('ko-KR')

    expect(state.resources.get('ko-KR:poi-plugin-a')).toEqual({ 'My Plugin': '내 플러그인' })
    expect(state.resources.has('ja-JP:poi-plugin-a')).toBe(true)
    expect(state.resources.has('en-US:poi-plugin-a')).toBe(false)
  })
})
