import { describe, expect, it } from 'vitest'

import {
  getNextEO,
  getNextPractice,
  getNextQuarterlyQuest,
  getNextQuest,
  getNextSenka,
} from '../countdown-time'

const at = (iso: string): number => Date.parse(iso)
const iso = (time: number): string => new Date(time).toISOString()

describe('UTC practice and quest countdowns', () => {
  it.each([
    ['2026-12-06T03:20:30.456Z', '2026-12-06T06:00:00.000Z'],
    ['2026-12-06T05:59:59.999Z', '2026-12-06T06:00:00.000Z'],
    ['2026-12-06T06:00:00.000Z', '2026-12-06T18:00:00.000Z'],
    ['2026-12-06T17:59:59.999Z', '2026-12-06T18:00:00.000Z'],
    ['2026-12-06T18:00:00.000Z', '2026-12-07T06:00:00.000Z'],
    ['2026-12-31T23:59:59.999Z', '2027-01-01T06:00:00.000Z'],
  ])('practice at %s -> %s', (now, expected) => {
    expect(iso(getNextPractice(at(now)))).toBe(expected)
  })

  it.each([
    ['2026-12-06T19:59:59.999Z', '2026-12-06T20:00:00.000Z'],
    ['2026-12-06T20:00:00.000Z', '2026-12-07T20:00:00.000Z'],
    ['2026-12-31T23:59:59.999Z', '2027-01-01T20:00:00.000Z'],
  ])('quest at %s -> %s', (now, expected) => {
    expect(iso(getNextQuest(at(now)))).toBe(expected)
  })
})

describe('Tokyo quarterly countdown (05:00 JST refresh, millisecond exact)', () => {
  it.each([
    ['2026-01-15T00:00:00.000Z', '2026-02-28T19:59:59.999Z'],
    ['2026-02-28T19:59:59.998Z', '2026-02-28T19:59:59.999Z'],
    ['2026-02-28T19:59:59.999Z', '2026-05-31T19:59:59.999Z'],
    ['2026-02-28T20:00:00.000Z', '2026-05-31T19:59:59.999Z'],
    ['2026-08-31T19:59:59.998Z', '2026-08-31T19:59:59.999Z'],
    ['2026-08-31T19:59:59.999Z', '2026-11-30T19:59:59.999Z'],
    ['2026-11-30T19:59:59.999Z', '2027-02-28T19:59:59.999Z'],
    ['2028-02-29T19:59:59.999Z', '2028-05-31T19:59:59.999Z'],
  ])('%s -> %s', (now, expected) => {
    expect(iso(getNextQuarterlyQuest(at(now)))).toBe(expected)
  })
})

describe('Tokyo senka countdown (end of month 21:59:59.999 JST)', () => {
  it.each([
    ['2026-01-15T00:00:00.000Z', '2026-01-31T12:59:59.999Z'],
    ['2026-01-31T12:59:59.998Z', '2026-01-31T12:59:59.999Z'],
    ['2026-01-31T12:59:59.999Z', '2026-02-28T12:59:59.999Z'],
    ['2026-02-28T12:59:59.998Z', '2026-02-28T12:59:59.999Z'],
    // moment's add(1, 'month') clamps the day, so Feb 28 -> Mar 28.
    ['2026-02-28T12:59:59.999Z', '2026-03-28T12:59:59.999Z'],
    ['2026-04-30T12:59:59.999Z', '2026-05-30T12:59:59.999Z'],
    ['2026-05-01T00:00:00.000Z', '2026-05-31T12:59:59.999Z'],
    ['2028-02-29T12:59:59.999Z', '2028-03-29T12:59:59.999Z'],
  ])('%s -> %s', (now, expected) => {
    expect(iso(getNextSenka(at(now)))).toBe(expected)
  })
})

describe('Tokyo end-of-month countdown', () => {
  it.each([
    ['2026-01-15T00:00:00.000Z', '2026-01-31T14:59:59.999Z'],
    ['2026-02-28T14:59:59.998Z', '2026-02-28T14:59:59.999Z'],
    ['2026-02-28T15:00:00.000Z', '2026-03-31T14:59:59.999Z'],
    ['2026-12-31T15:00:00.000Z', '2027-01-31T14:59:59.999Z'],
    ['2028-02-29T15:00:00.000Z', '2028-03-31T14:59:59.999Z'],
  ])('%s -> %s', (now, expected) => {
    expect(iso(getNextEO(at(now)))).toBe(expected)
  })
})
