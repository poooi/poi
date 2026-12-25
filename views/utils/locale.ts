export interface LocaleEntry {
  locale: string
  lng: string
}

export const LOCALES: readonly LocaleEntry[] = [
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

export const normalizeLanguage = (language: string): string => {
  if (!LOCALES.some((lng) => lng.locale === language)) {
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
