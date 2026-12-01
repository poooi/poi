/**
 * Ship art normally comes from the KanColle server or the local cache. Neither
 * exists in Storybook, so render an inline SVG placeholder with the same
 * silhouette slot. Keeping it inline avoids dead network requests and broken
 * image icons.
 */
const createPlaceholder = (label: string, damaged: boolean): string => {
  const background = damaged ? '#5b2b2b' : '#23384f'
  const accent = damaged ? '#d98b8b' : '#7fa8c9'
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="218" height="121" viewBox="0 0 218 121">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${background}"/>
      <stop offset="1" stop-color="#15202b"/>
    </linearGradient>
  </defs>
  <rect width="218" height="121" fill="url(#g)"/>
  <circle cx="172" cy="30" r="42" fill="${accent}" opacity="0.18"/>
  <path d="M0 98 Q52 66 108 92 T218 76 V121 H0Z" fill="${accent}" opacity="0.22"/>
  <text x="12" y="111" fill="#f4f7fb" font-family="sans-serif" font-size="11">${label}</text>
</svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

export const shipImgType = [
  'banner',
  'card',
  'remodel',
  'character_up',
  'character_full',
  'full',
  'supply_character',
  'album_status',
]

export const slotItemImgType = [
  'airunit_banner',
  'airunit_fairy',
  'airunit_name',
  'btxt_flat',
  'cart_t',
  'card',
  'item_character',
  'item_on',
  'item_up',
  'remodel',
  'statustop_item',
]

export function getShipImgPath(
  id: number,
  type: string,
  damaged: boolean,
  _ip: string | undefined,
  _version?: string | number,
): string {
  return createPlaceholder(`${type} #${id}`, damaged)
}

export function getShipBackgroundPath(_rank?: number, _ip?: string): string {
  return createPlaceholder('ship background', false)
}

export function getSlotItemBackgroundPath(_rank?: number, _ip?: string): string {
  return createPlaceholder('equip background', false)
}

export function getSlotItemImgPath(
  id: number,
  type: string,
  _ip?: string,
  _version?: string | number,
): string {
  return createPlaceholder(`${type} #${id}`, false)
}
