import type { APIMstShip } from 'kcsapi/api_start2/getData/response'

import data from 'views/utils/__tests__/fixtures/api_start2.json'
import { indexify } from 'views/utils/tools'
import { describe, expect, it } from 'vitest'

import {
  buildRemodelFamilies,
  createShipSearchIndex,
  matchShip,
  normalizeSearchText,
  queryForms,
} from '../ship-match'

const $ships = indexify<APIMstShip>(data.api_mst_ship)

// A slice of what poi-plugin-translator loads into the `resources` namespace.
const TRANSLATIONS: Record<string, string[]> = {
  大和: ['Yamato', '大和', '大和'],
  大和改二: ['Yamato Kai Ni', '大和改二', '大和改二'],
  武蔵: ['Musashi', '武藏', '武藏'],
  武蔵改二: ['Musashi Kai Ni', '武藏改二', '武藏改二'],
  Ташкент: ['Tashkent', '塔什干', '塔什干'],
  南海: ['Nankai', '南海', '南海'],
  野埼: ['Nosaki', '野埼', '野埼'],
  Iowa: ['Iowa', '衣阿华', '愛荷華'],
}

const keysOf = createShipSearchIndex($ships, (name) => TRANSLATIONS[name] ?? [])

const byName = (name: string): APIMstShip => {
  const ship = data.api_mst_ship.find((s) => s.api_name === name)
  if (!ship) throw new Error(`${name} is not in the fixture`)
  return ship
}

const match = (name: string, query: string) => matchShip(keysOf(byName(name)), queryForms(query))

describe('normalizeSearchText', () => {
  it('folds width, case, katakana and separators', () => {
    expect(normalizeSearchText('ＹＡＭＡＴＯ Kai-Ni')).toBe('yamatokaini')
    expect(normalizeSearchText('ヤマト')).toBe('やまと')
    expect(normalizeSearchText('たいげい・りゅうほう')).toBe('たいげいりゅうほう')
  })

  it('folds the long vowel mark the same way after katakana and hiragana', () => {
    expect(normalizeSearchText('ヴェール')).toBe(normalizeSearchText('ゔぇーる'))
  })
})

describe('buildRemodelFamilies', () => {
  it('joins forms whose names differ', () => {
    const family = buildRemodelFamilies($ships).get(byName('南海').api_id) ?? []
    expect(family.map((s) => s.api_name)).toEqual(expect.arrayContaining(['南海', '野埼']))
  })

  it('joins conversion loops and branches into one family', () => {
    const families = buildRemodelFamilies($ships)
    expect(families.get(byName('大和改二重').api_id)).toBe(families.get(byName('大和').api_id))
    expect(families.get(byName('龍鳳改二').api_id)).toBe(families.get(byName('大鯨').api_id))
    expect(families.get(byName('Верный').api_id)).toBe(families.get(byName('響').api_id))
  })
})

describe('matchShip', () => {
  it('matches kana in either script and romaji', () => {
    for (const query of ['ヤマト', 'やまと', 'yamato', 'YAMATO']) {
      expect(match('大和', query)).toEqual({ kind: 'direct' })
    }
  })

  it('matches the full reading including the remodel suffix', () => {
    for (const query of ['やまとかいに', 'ヤマトカイニ', 'yamatokaini', 'yamato kai ni']) {
      expect(match('大和改二', query)).toEqual({ kind: 'direct' })
    }
    expect(match('大和改二重', 'やまとかいにじゅう')).toEqual({ kind: 'direct' })
  })

  it('reads a romaji query as kana too', () => {
    expect(match('Ташкент', 'tashukento')).toEqual({ kind: 'direct' })
    expect(match('野埼', 'nosaki')).toEqual({ kind: 'direct' })
  })

  it('matches every reading of a ship that has two', () => {
    expect(match('龍鳳', 'りゅうほう')).toEqual({ kind: 'direct' })
    expect(match('龍鳳', 'たいげい')).toEqual({ kind: 'direct' })
    expect(match('龍鳳', 'たいげい・りゅうほう')).toEqual({ kind: 'direct' })
    expect(match('龍鳳改', 'りゅうほうかい')).toEqual({ kind: 'direct' })
  })

  it('matches a reading whose words are joined by ・ as a whole', () => {
    for (const query of ['プリンツ・オイゲン', 'プリンツオイゲン', 'purintsuoigen', 'オイゲン']) {
      expect(match('Prinz Eugen', query)).toEqual({ kind: 'direct' })
    }
    expect(match('Prinz Eugen改', 'ぷりんつおいげんかい')).toEqual({ kind: 'direct' })
    expect(match('Gambier Bay Mk.II', 'がんびあべい')).toEqual({ kind: 'direct' })
  })

  it('matches simplified and traditional Chinese names', () => {
    expect(match('武蔵改二', '武藏')).toEqual({ kind: 'direct' })
    expect(match('Ташкент', '塔什干')).toEqual({ kind: 'direct' })
    expect(match('Iowa', '衣阿华')).toEqual({ kind: 'direct' })
    expect(match('Iowa', '愛荷華')).toEqual({ kind: 'direct' })
  })

  it('finds other forms of the same ship, both ways', () => {
    expect(match('野埼', '南海')).toEqual({ kind: 'family', via: byName('南海') })
    expect(match('南海', '野埼')).toEqual({ kind: 'family', via: byName('野埼') })
    expect(match('南海', 'nosaki')).toEqual({ kind: 'direct' })
    expect(match('Верный', '響')).toEqual({ kind: 'family', via: byName('響') })
    expect(match('龍鳳改二', '大鯨')).toEqual({ kind: 'family', via: byName('大鯨') })
  })

  it('reaches other forms by base name only, not by a shared suffix', () => {
    // 大和改二 is in 大和's family, but a query for it must not pull in 大和.
    expect(match('大和', '大和改二')).toBeUndefined()
    expect(match('大和', '改二')).toBeUndefined()
  })

  it('matches everything on an empty query', () => {
    expect(match('大和', '  ')).toEqual({ kind: 'direct' })
  })

  it('rejects unrelated ships', () => {
    expect(match('大和', 'むさし')).toBeUndefined()
    expect(match('武蔵', '塔什干')).toBeUndefined()
  })
})
