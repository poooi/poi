import { createInstance } from 'i18next'
import { initReactI18next } from 'react-i18next'

import { config } from './config-instance'

const LOCALES = [
  { locale: 'zh-CN', lng: '简体中文' },
  { locale: 'zh-TW', lng: '正體中文' },
  { locale: 'ja-JP', lng: '日本語' },
  { locale: 'en-US', lng: 'English' },
  { locale: 'ko-KR', lng: '한국어' },
]

type I18nResources = Record<string, Record<string, object>>
type ModuleData = Record<string, unknown>

const modules = import.meta.glob<ModuleData>('../../i18n/*/*.json', {
  eager: true,
  import: 'default',
})

const resources: I18nResources = {}
const namespaces = new Set<string>()

for (const [filePath, data] of Object.entries(modules)) {
  const match = /\/i18n\/([^/]+)\/([^/]+)\.json$/.exec(filePath)
  if (!match) continue
  const [, namespace, locale] = match
  namespaces.add(namespace)
  resources[locale] ??= {}
  resources[locale][namespace] = data
}

const normalizeLanguage = (language: string): string => {
  if (LOCALES.some(({ locale }) => locale === language)) return language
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

const language = normalizeLanguage(String(config.get('poi.misc.language', 'en-US') ?? 'en-US'))

const i18next = createInstance()

void i18next.use(initReactI18next).init({
  lng: language,
  fallbackLng: 'en-US',
  resources,
  ns: Array.from(namespaces),
  defaultNS: 'others',
  interpolation: {
    escapeValue: false,
  },
  nsSeparator: ':',
  returnObjects: true,
  react: {
    useSuspense: false,
    nsMode: 'fallback',
    bindI18nStore: 'added',
  },
})

export const setStoryLanguage = (locale: string): void => {
  const next = normalizeLanguage(locale)
  window.language = next
  void i18next.changeLanguage(next)
}

export const addGlobalI18n = (namespace: string): void => {
  const fixedT = i18next.getFixedT(i18next.language, namespace)
  window.i18n[namespace] = {
    fixedT,
    __: (value: string) => fixedT(value),
    __n: (value: string) => fixedT(value),
    setLocale: () => undefined,
  }
}

export const emitResourceAddedDebounce = (): void => undefined
export const addResourceBundleDebounce: typeof i18next.addResourceBundle = (...args) => {
  return i18next.addResourceBundle(...args)
}

const i18nFallbacks: Window['i18n'] = {}
for (const namespace of namespaces) {
  const fixedT = i18next.getFixedT(language, namespace)
  i18nFallbacks[namespace] = {
    fixedT,
    __: (value: string) => fixedT(value),
    __n: (value: string) => fixedT(value),
    setLocale: () => undefined,
  }
}
i18nFallbacks.resources = {
  __: (value: string) => value,
  translate: (_locale: string, value: string) => value,
  fixedT: i18next.getFixedT(language),
}

window.LOCALES = LOCALES
window.language = language
window.i18next = i18next
// `LanguageConfig` rewrites `window.i18n[ns].fixedT`; mirror production by
// exposing a fallback instance for every loaded namespace.
window.i18n = i18nFallbacks

export { LOCALES }
export default i18next
