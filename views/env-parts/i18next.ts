import type { TFunction } from 'i18next'

import { readJSONSync, writeFileSync } from 'fs-extra'
import { globSync } from 'glob'
import { createInstance } from 'i18next'
import { toString, each, debounce } from 'lodash'
import path from 'path'
import { initReactI18next } from 'react-i18next'
import { format } from 'util'
import { readI18nResources, escapeI18nKey, cjkSpacing } from 'views/utils/tools'

import { config } from './config'
import { isMain, ROOT } from './const'
import { dbg } from './dbg'

const LOCALES = [
  {
    locale: 'zh-CN',
    lng: '简体中文',
  },
  {
    locale: 'zh-TW',
    lng: '正體中文',
  },
  {
    locale: 'ja-JP',
    lng: '日本語',
  },
  {
    locale: 'en-US',
    lng: 'English',
  },
  {
    locale: 'ko-KR',
    lng: '한국어',
  },
]

type I18nResources = Record<string, Record<string, object>>

const textSpacingCJK = config.get('poi.appearance.textspacingcjk', true)

const spacing = textSpacingCJK ? cjkSpacing : toString

const i18nFiles = globSync(path.join(ROOT, 'i18n', '*'), { windowsPathsNoEscape: true })

const mainPoiNs = i18nFiles.map((i) => path.basename(i))

const readMainPoiResources = (locale: string): Record<string, object> => {
  const resources: Record<string, object> = {}
  each(i18nFiles, (i18nFile) => {
    const namespace = path.basename(i18nFile)
    resources[namespace] = readI18nResources(path.join(i18nFile, `${locale}.json`))
  })
  return resources
}

declare global {
  interface Window {
    /** @deprecated Use `config.get('poi.misc.language')` instead */
    language?: string
    /** @deprecated Use `import { LOCALES } from 'views/env-parts/i18next'` instead */
    LOCALES: Array<{ locale: string; lng: string }>
    /** @deprecated Use `import i18next from 'views/env-parts/i18next'` instead */
    i18next?: ReturnType<typeof createInstance>
    /** @deprecated Use `import { addGlobalI18n } from 'views/env-parts/i18next'` instead */
    i18n: Record<string, FallbackInstance | ResourcesFallback>
  }
}
window.LOCALES = LOCALES

export const normalizeLanguage = (language: string) => {
  if (!LOCALES.map((lng) => lng.locale).includes(language)) {
    switch (language.slice(0, 2).toLowerCase()) {
      case 'zh':
        return 'zh-TW'
      case 'ja':
        return 'ja-JP'
      case 'ko':
        return 'ko-KR'
      default:
        return 'en-US'
    }
  }
  return language
}

const language = (window.language = normalizeLanguage(
  config.get('poi.misc.language', navigator.language) ?? 'en-US',
))

const i18next = createInstance()

// Startup only reads the selected language. Other languages are added when
// `changeLanguage()` asks for them, including plugin bundles registered below.
const loadedLanguages = new Set([language])
const mainPoiRes: I18nResources = {
  [language]: readMainPoiResources(language),
}

i18next.use(initReactI18next).init({
  lng: language,
  fallbackLng: false,
  resources: mainPoiRes,
  ns: mainPoiNs,
  defaultNS: 'others',
  interpolation: {
    escapeValue: false,
  },
  nsSeparator: ':',
  returnObjects: true, // allow returning objects
  debug: dbg?.extra('i18next')?.isEnabled(),
  react: {
    useSuspense: true,
    nsMode: 'fallback',
  },
  saveMissing: dbg && dbg?.extra('i18next-save-missing')?.isEnabled(),
  missingKeyHandler: function (lng, ns, key, fallbackValue) {
    if (!ns || ns == '') {
      ns = 'others'
    }
    if (ns !== 'data' && i18nFiles.map((i) => path.basename(i)).includes(ns)) {
      try {
        const p = path.join(ROOT, 'i18n', ns, `${lng}.json`)
        const cnt = readJSONSync(p)
        let val = fallbackValue
        if (val.startsWith(ns)) {
          val = val.split(/:(.+)/)[1]
        }
        cnt[key] = val
        writeFileSync(p, JSON.stringify(cnt, undefined, 2) + '\n')
      } catch (_e) {
        return
      }
    }
  },
})

// for test
if (dbg?.isEnabled()) {
  window.i18next = i18next
}

export interface FallbackInstance {
  fixedT: TFunction
  __: (key: string, ...args: unknown[]) => string
  __n: (key: string, ...args: unknown[]) => string
  setLocale: (locale: string) => void
}

// shape of the special `window.i18n.resources` entry
export interface ResourcesFallback {
  fixedT: TFunction
  __: (str: string) => string
  translate: (locale: string, str: string) => string
}

// FIXME: simulating window.i18n with i18next
// to be removed in next major release
window.i18n = {}
const i18nHack = window.i18n

const getCurrentLanguage = (): string => i18next.resolvedLanguage ?? i18next.language ?? language

const refreshGlobalI18n = (locale: string) => {
  each(i18nHack, (entry, namespace) => {
    entry.fixedT = i18next.getFixedT(locale, namespace)
  })
}

// export addGlobalI18n for plugin manager usage
export const addGlobalI18n = (namespace: string) => {
  const fixedT = i18next.getFixedT(getCurrentLanguage(), namespace)
  const __: (key: string, ...args: unknown[]) => string = (str, ...args) =>
    format(i18nHack[namespace].fixedT(escapeI18nKey(str)), ...args)
  const __n: (key: string, ...args: unknown[]) => string = (str, ...args) =>
    format(i18nHack[namespace].fixedT(escapeI18nKey(str)), ...args)
  i18nHack[namespace] = {
    fixedT,
    __,
    __n,
    setLocale: () => undefined,
  }
}

export type LanguageResourceLoader = (language: string) => void

const languageResourceLoaders = new Set<LanguageResourceLoader>()

/**
 * Registers a loader for non-host translation bundles (plugins). Loaders run
 * before the language changes, so lookups never observe a half-loaded locale.
 */
export const registerLanguageResourceLoader = (loader: LanguageResourceLoader) => {
  languageResourceLoaders.add(loader)
}

const addMainPoiResources = (locale: string) => {
  if (loadedLanguages.has(locale)) return
  each(readMainPoiResources(locale), (resources, namespace) => {
    i18next.addResourceBundle(locale, namespace, resources, true, true)
  })
  loadedLanguages.add(locale)
}

const changeLanguage = i18next.changeLanguage.bind(i18next)

i18next.changeLanguage = (lng?: string, callback?: Parameters<typeof changeLanguage>[1]) => {
  const target = typeof lng === 'string' ? normalizeLanguage(lng) : lng
  if (typeof target === 'string') {
    addMainPoiResources(target)
    each([...languageResourceLoaders], (loader) => loader(target))
  }
  const result = changeLanguage(target, callback)
  void result.then(() => refreshGlobalI18n(getCurrentLanguage()))
  return result
}

if (isMain) {
  each(mainPoiNs, (ns) => addGlobalI18n(ns))
}

export const emitResourceAddedDebounce = debounce(() => {
  // @ts-expect-error simulate added event
  i18next.store.emit('added', i18next.language, 'others', {})
}, 500)

export const addResourceBundleDebounce: typeof i18next.addResourceBundle = (...props) => {
  const response = i18next.addResourceBundle(...props)
  emitResourceAddedDebounce()
  return response
}

window.i18n.resources = {
  __: (str: string) => spacing(str),
  translate: (locale: string, str: string) => spacing(str),
  fixedT: i18next.getFixedT(getCurrentLanguage()),
}

// inject translator for English names
if (!isMain && config.get('plugin.poi-plugin-translator.enable', false)) {
  try {
    // TODO: handle type definition
    require('poi-plugin-translator').pluginDidLoad()
  } catch (e) {
    console.warn('poi-plugin-translator', e)
  }
}

export default i18next
