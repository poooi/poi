// Fixed-offset date arithmetic for the admiral panel countdowns.
//
// Practice/quest timers are expressed in UTC, while the monthly/quarterly
// timers use Japan Time (UTC+9, no daylight saving). Both are fixed offsets,
// so plain Date arithmetic matches moment-timezone without loading its tz
// table at startup.

const HOUR = 60 * 60 * 1000
const TOKYO_OFFSET = 9 * HOUR

const toTokyoWallTime = (time: number): Date => new Date(time + TOKYO_OFFSET)
const fromTokyoWallTime = (wallTime: number): number => wallTime - TOKYO_OFFSET

const tokyoMonthEnd = (
  year: number,
  month: number,
  hours: number,
  minutes: number,
  seconds: number,
  milliseconds: number,
): Date => new Date(Date.UTC(year, month + 1, 0, hours, minutes, seconds, milliseconds))

export const getNextPractice = (now = Date.now()): number => {
  const date = new Date(now)
  const nowHour = date.getUTCHours()
  if (nowHour < 6) {
    date.setUTCHours(6, 0, 0, 0)
  } else if (nowHour < 18) {
    date.setUTCHours(18, 0, 0, 0)
  } else {
    date.setUTCDate(date.getUTCDate() + 1)
    date.setUTCHours(6, 0, 0, 0)
  }
  return date.getTime()
}

export const getNextQuest = (now = Date.now()): number => {
  const date = new Date(now)
  const nowHour = date.getUTCHours()
  if (nowHour < 20) {
    date.setUTCHours(20, 0, 0, 0)
  } else {
    date.setUTCDate(date.getUTCDate() + 1)
    date.setUTCHours(20, 0, 0, 0)
  }
  return date.getTime()
}

export const getNextQuarterlyQuest = (now = Date.now()): number => {
  const tokyo = toTokyoWallTime(now)
  // moment's `endOf('month').add(5, 'hour')` from February lands on
  // 04:59:59.999 JST, one millisecond before the 05:00 refresh.
  const boundary = new Date(Date.UTC(tokyo.getUTCFullYear(), 2, 1, 4, 59, 59, 999))
  while (fromTokyoWallTime(boundary.getTime()) <= now) {
    boundary.setUTCMonth(boundary.getUTCMonth() + 3)
  }
  return fromTokyoWallTime(boundary.getTime())
}

export const getNextSenka = (now = Date.now()): number => {
  const tokyo = toTokyoWallTime(now)
  const year = tokyo.getUTCFullYear()
  const month = tokyo.getUTCMonth()
  const monthEnd = tokyoMonthEnd(year, month, 21, 59, 59, 999)
  if (fromTokyoWallTime(monthEnd.getTime()) > now) {
    return fromTokyoWallTime(monthEnd.getTime())
  }

  // Match moment's `add(1, 'month')`: keep the day of month but clamp it to
  // the target month (e.g. Feb 28 -> Mar 28, Apr 30 -> May 30).
  const targetMonth = month + 1
  const targetMonthEnd = tokyoMonthEnd(year, targetMonth, 21, 59, 59, 999)
  const day = Math.min(monthEnd.getUTCDate(), targetMonthEnd.getUTCDate())
  const nextMonth = new Date(Date.UTC(year, targetMonth, day, 21, 59, 59, 999))
  return fromTokyoWallTime(nextMonth.getTime())
}

export const getNextEO = (now = Date.now()): number => {
  const tokyo = toTokyoWallTime(now)
  return fromTokyoWallTime(
    tokyoMonthEnd(tokyo.getUTCFullYear(), tokyo.getUTCMonth(), 23, 59, 59, 999).getTime(),
  )
}
