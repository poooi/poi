import type { APIMstShip } from 'kcsapi/api_start2/getData/response'

import { isRomaji, toHiragana, toRomaji } from 'wanakana'

/**
 * Ship-name matching for the search panel.
 *
 * A query is compared against several spellings of each ship, all folded into
 * one normal form first: full-width to half-width, lower case, katakana to
 * hiragana, and separators dropped. Each spelling is then also compared in
 * romaji, so ヤマト, やまと and yamato are the same query.
 *
 * - its own name, every translation the caller supplies, and its reading
 * - its full reading, built from `api_yomi` plus the reading of its remodel
 *   suffix (大和改二 → やまとかいに), since `api_yomi` only covers the base name
 * - the base names of every other form in its remodel family (南海 ↔ 野埼,
 *   響 ↔ Верный), matched separately so the panel can list them after the
 *   ships that matched directly
 */

/** Player ships; ids from here on are abyssal. */
const ABYSSAL_SHIP_MIN_ID = 1501

/** Dropped before comparing: spacing and punctuation that names spell differently. */
const SEPARATORS = /[\s・·\-‐–'’.。、,，]/g

/**
 * Readings of the remodel suffixes printed after a base name. A suffix with
 * any other character gets no full reading; its other spellings still match.
 */
const SUFFIX_READINGS: Record<string, string> = {
  改: 'かい',
  二: 'に',
  三: 'さん',
  重: 'じゅう',
  甲: 'こう',
  乙: 'おつ',
  丙: 'へい',
  丁: 'てい',
  戊: 'ぼ',
  航: 'こう',
  特: 'とく',
  護: 'ご',
  母: 'ぼ',
  補: 'ほ',
  戦: 'せん',
  偵: 'てい',
  哨: 'しょう',
  襲: 'しゅう',
}

/** Folds text into the form every comparison uses. */
export const normalizeSearchText = (text: string): string =>
  toHiragana(text.normalize('NFKC').toLowerCase().replace(SEPARATORS, ''), {
    passRomaji: true,
    // Leave ー alone: wanakana would turn it into a vowel after katakana but
    // not after hiragana, so ヴェール and ゔぇーる would fold differently.
    convertLongVowelMark: false,
  })

/** The romaji spelling of already-normalised text; kanji pass through. */
const romajiOf = (normalized: string): string => toRomaji(normalized).replace(/['-]/g, '')

/** Both spellings a candidate is compared in. */
const formsOf = (text: string | undefined): string[] => {
  if (!text) return []
  const normalized = normalizeSearchText(text)
  if (!normalized) return []
  const romaji = romajiOf(normalized)
  return romaji === normalized ? [normalized] : [normalized, romaji]
}

/**
 * The spellings a query is looked for in. Romaji input is also tried as kana,
 * as an IME would convert it, so nosaki finds the reading のさき.
 */
export const queryForms = (query: string): string[] => {
  const normalized = normalizeSearchText(query)
  if (!normalized) return []
  const forms = new Set([normalized, romajiOf(normalized)])
  if (isRomaji(normalized)) forms.add(toHiragana(normalized))
  return [...forms].filter(Boolean)
}

/**
 * The reading whole, then each part between `・`. The dot separates two
 * readings in 大鯨 / 龍鳳's たいげい・りゅうほう, but the words of one reading in
 * プリンツ・オイゲン, and nothing in the master data tells the two apart. Keeping
 * both covers either: the whole reading for プリンツオイゲン, the parts so that
 * each part's remodel-suffix reading (りゅうほうかい) can be built.
 */
const readingsOf = (ship: APIMstShip): string[] => {
  const yomi = ship.api_yomi ?? ''
  return [...new Set([yomi, ...yomi.split('・')])].filter(Boolean)
}

const suffixReading = (suffix: string): string | undefined => {
  let reading = ''
  for (const char of suffix) {
    const part = SUFFIX_READINGS[char]
    if (part == null) return undefined
    reading += part
  }
  return reading
}

/**
 * Remodel families: the connected parts of the `api_aftershipid` graph. It is
 * treated as undirected so that conversion loops (改二 ⇄ 改二重) and branches
 * whose name changes (大鯨 → 龍鳳) land in one family.
 */
export const buildRemodelFamilies = (
  $ships: Record<string | number, APIMstShip> | undefined,
): Map<number, APIMstShip[]> => {
  const players = Object.values($ships ?? {}).filter(
    (ship) => ship?.api_id != null && ship.api_id < ABYSSAL_SHIP_MIN_ID,
  )
  const parent = new Map<number, number>(players.map((ship) => [ship.api_id, ship.api_id]))
  const find = (id: number): number => {
    let root = id
    while (parent.get(root) !== root) root = parent.get(root) ?? root
    parent.set(id, root)
    return root
  }
  for (const ship of players) {
    const after = Number(ship.api_aftershipid ?? 0)
    if (after > 0 && parent.has(after)) parent.set(find(after), find(ship.api_id))
  }
  const families = new Map<number, APIMstShip[]>()
  for (const ship of players) {
    const root = find(ship.api_id)
    families.set(root, [...(families.get(root) ?? []), ship])
  }
  const byShip = new Map<number, APIMstShip[]>()
  for (const members of families.values()) {
    for (const ship of members) byShip.set(ship.api_id, members)
  }
  return byShip
}

/**
 * The family member a ship's name extends, if any: 大和 for 大和改二重. The
 * shortest one is taken so the whole suffix is read, not just its last token.
 */
const baseOf = (ship: APIMstShip, family: APIMstShip[]): APIMstShip | undefined => {
  let base: APIMstShip | undefined
  for (const other of family) {
    if (
      other.api_name.length < ship.api_name.length &&
      ship.api_name.startsWith(other.api_name) &&
      (!base || other.api_name.length < base.api_name.length)
    ) {
      base = other
    }
  }
  return base
}

export interface ShipSearchKeys {
  /** Spellings of this ship itself. */
  direct: string[]
  /** Spellings of each base name in its family, with the ship they belong to. */
  family: { ship: APIMstShip; forms: string[] }[]
}

/** Every translation a name should match, whichever language poi displays. */
export type TranslationsOf = (name: string) => (string | undefined)[]

export const buildShipSearchKeys = (
  ship: APIMstShip,
  family: APIMstShip[],
  translationsOf: TranslationsOf,
): ShipSearchKeys => {
  const base = baseOf(ship, family)
  const suffix = base ? suffixReading(ship.api_name.slice(base.api_name.length)) : ''
  const readings = readingsOf(ship)
  const direct = [
    ship.api_name,
    ...translationsOf(ship.api_name),
    ...readings,
    ...(suffix ? readings.map((reading) => reading + suffix) : []),
  ].flatMap(formsOf)

  // Only base names: a family match on a suffix would let 改二 pull in every
  // ship that has a 改二 anywhere in its line.
  const familyKeys = family
    .filter((member) => member !== ship && !baseOf(member, family))
    .map((member) => ({
      ship: member,
      forms: [member.api_name, ...translationsOf(member.api_name), ...readingsOf(member)].flatMap(
        formsOf,
      ),
    }))

  return { direct: [...new Set(direct)], family: familyKeys }
}

export type ShipMatch = { kind: 'direct' } | { kind: 'family'; via: APIMstShip }

const anyIncludes = (candidates: string[], forms: string[]) =>
  candidates.some((candidate) => forms.some((form) => candidate.includes(form)))

/** How a ship matches the query forms, if it does at all. */
export const matchShip = (keys: ShipSearchKeys, forms: string[]): ShipMatch | undefined => {
  if (forms.length === 0 || anyIncludes(keys.direct, forms)) return { kind: 'direct' }
  const hit = keys.family.find(({ forms: candidates }) => anyIncludes(candidates, forms))
  return hit ? { kind: 'family', via: hit.ship } : undefined
}

/**
 * Builds search keys on demand and keeps them, for one set of master data and
 * one set of translations: the panel remounts on every open, so a fresh index
 * per mount picks up translations a plugin loaded since.
 */
export const createShipSearchIndex = (
  $ships: Record<string | number, APIMstShip> | undefined,
  translationsOf: TranslationsOf,
) => {
  const families = buildRemodelFamilies($ships)
  const cache = new Map<number, ShipSearchKeys>()
  return (ship: APIMstShip): ShipSearchKeys => {
    let keys = cache.get(ship.api_id)
    if (!keys) {
      keys = buildShipSearchKeys(ship, families.get(ship.api_id) ?? [ship], translationsOf)
      cache.set(ship.api_id, keys)
    }
    return keys
  }
}
