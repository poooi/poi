import { describe, expect, it } from 'vitest'

import {
  getTanakalendarQuarterMonth,
  isDifferentDay,
  isDifferentMonth,
  isDifferentQuarter,
  isDifferentWeek,
  isDifferentYear,
} from '../quests/time'

// All boundaries below are 05:00 JST, which is 00:00 UTC+4. `19:59:59.999Z`
// is one millisecond before the refresh, `20:00:00.000Z` is the refresh.
const beforeRefresh = Date.parse('2026-08-31T19:59:59.999Z')
const atRefresh = Date.parse('2026-08-31T20:00:00.000Z')
const afterRefresh = atRefresh + 1

describe('quest reset boundaries (05:00 JST / 00:00 UTC+4)', () => {
  it('changes day only at the exact refresh instant', () => {
    expect(isDifferentDay(atRefresh, beforeRefresh)).toBe(true)
    expect(isDifferentDay(atRefresh, atRefresh)).toBe(false)
    expect(isDifferentDay(atRefresh + 1000, atRefresh)).toBe(false)
    expect(isDifferentDay(afterRefresh, atRefresh)).toBe(false)
  })

  it('changes month at the exact refresh instant and keeps milliseconds', () => {
    expect(isDifferentMonth(atRefresh, beforeRefresh)).toBe(true)
    expect(isDifferentMonth(atRefresh, atRefresh)).toBe(false)
    expect(isDifferentMonth(atRefresh, atRefresh - 1)).toBe(true)
  })

  it('changes Tanaka quarter at the September refresh', () => {
    expect(isDifferentQuarter(atRefresh, beforeRefresh)).toBe(true)
    expect(isDifferentQuarter(atRefresh, atRefresh)).toBe(false)
    expect(isDifferentQuarter(atRefresh, atRefresh - 1)).toBe(true)
    expect(getTanakalendarQuarterMonth(beforeRefresh)).toEqual([8106, 2])
    expect(getTanakalendarQuarterMonth(atRefresh)).toEqual([8107, 0])
  })

  it('changes a September yearly reset only at the exact refresh instant', () => {
    expect(isDifferentYear(atRefresh, beforeRefresh, 9)).toBe(true)
    expect(isDifferentYear(atRefresh, atRefresh, 9)).toBe(false)
    expect(isDifferentYear(atRefresh, atRefresh - 1, 9)).toBe(true)
    // A March reset is unaffected by the September boundary.
    expect(isDifferentYear(atRefresh, beforeRefresh, 3)).toBe(false)
  })

  it('changes week at Monday 05:00 JST', () => {
    // 2026-09-07 is a Monday: 20:00Z on the previous day is 05:00 JST.
    const mondayBefore = Date.parse('2026-09-06T19:59:59.999Z')
    const mondayAfter = Date.parse('2026-09-06T20:00:00.000Z')
    expect(isDifferentWeek(mondayAfter, mondayBefore)).toBe(true)
    expect(isDifferentWeek(mondayAfter, mondayAfter)).toBe(false)
    expect(isDifferentWeek(mondayAfter, mondayAfter - 1)).toBe(true)
  })

  it('keeps the Tanaka quarter aligned from February', () => {
    expect(getTanakalendarQuarterMonth(Date.parse('2026-02-28T19:59:59.999Z'))).toEqual([8104, 2])
    expect(getTanakalendarQuarterMonth(Date.parse('2026-02-28T20:00:00.000Z'))).toEqual([8105, 0])
    expect(getTanakalendarQuarterMonth(Date.parse('2026-05-31T19:59:59.999Z'))).toEqual([8105, 2])
    expect(getTanakalendarQuarterMonth(Date.parse('2026-05-31T20:00:00.000Z'))).toEqual([8106, 0])
  })
})
