import i18next from 'views/env-parts/i18next'

/**
 * FCD ship-tag names are user data, not product translations: the game writes
 * them into the FCD snapshot and poi shows them verbatim. Stories that assert
 * the tag tooltip therefore have to use the same fixture values instead of a
 * hardcoded locale string.
 */
const fleetNames: Record<string, string[] | undefined> = {
  'en-US': ['Event Fleet'],
  'ja-JP': ['イベント艦隊'],
  'ko-KR': ['이벤트 함대'],
  'zh-CN': ['活动舰队'],
  'zh-TW': ['活動艦隊'],
}

export const SHIP_TAG_COLOR = '#123456'
export const SHIP_TAG_MAP_NAME = 'E-1'

export const eventShipTag = {
  color: [SHIP_TAG_COLOR],
  fleetname: fleetNames,
  mapname: [SHIP_TAG_MAP_NAME],
}

/** "Event Fleet - E-1" in the current locale, following StatusLabel's lookup. */
export const getEventShipTagDescription = (): string => {
  const name = fleetNames[i18next.language]?.[0] ?? i18next.t('main:Ship tag')
  return `${name} - ${SHIP_TAG_MAP_NAME}`
}
