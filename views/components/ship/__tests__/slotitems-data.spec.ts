import { createInstance } from 'i18next'
import { describe, expect, it, vi } from 'vitest'

import { getItemData } from '../slotitems-data'

vi.mock('views/env-parts/i18next', () => ({
  default: { t: (key: string) => `global ${key}` },
}))

const gun = { api_type: [1, 1, 1, 1], api_houg: 2, api_houm: -1, api_leng: 1 }

describe('getItemData', () => {
  it('works with the equipment alone, as plugins call it', () => {
    expect(getItemData(gun)).toEqual([
      'global data:Firepower +2',
      'global data:Accuracy -1',
      'global data:Range global data:Short',
    ])
  })

  it('translates with the given t', async () => {
    const t = await createInstance().init({
      lng: 'en',
      resources: { en: { data: { Firepower: 'own Firepower' } } },
    })
    expect(getItemData({ api_type: [1, 1, 1, 1], api_houg: 2 }, t)).toEqual(['own Firepower +2'])
  })
})
