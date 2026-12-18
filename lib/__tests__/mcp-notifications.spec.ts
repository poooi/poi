import { afterEach, describe, expect, it, vi } from 'vitest'

import { createNotificationFeed } from '../mcp-notifications'

const item = (message: string) => ({ type: 'others', title: 'poi', message })
const clock = () => new Date('2026-12-18T00:00:00.000Z')

describe('MCP notification feed', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('numbers and timestamps notifications and lists the newer ones', () => {
    const feed = createNotificationFeed(100, clock)
    feed.push(item('a'))
    feed.push(item('b'))
    expect(feed.list()).toEqual([
      { ...item('a'), id: 1, time: '2026-12-18T00:00:00.000Z' },
      { ...item('b'), id: 2, time: '2026-12-18T00:00:00.000Z' },
    ])
    expect(feed.list(1).map((n) => n.message)).toEqual(['b'])
  })

  it('keeps only the newest ones, and ids keep counting', () => {
    const feed = createNotificationFeed(2, clock)
    for (const message of ['a', 'b', 'c']) feed.push(item(message))
    expect(feed.list().map((n) => n.id)).toEqual([2, 3])
    feed.clear()
    expect(feed.list()).toEqual([])
    expect(feed.push(item('d')).id).toBe(4)
  })

  it('answers a wait at once when newer ones are kept', async () => {
    const feed = createNotificationFeed(100, clock)
    feed.push(item('a'))
    await expect(feed.wait(0, 1000)).resolves.toHaveLength(1)
  })

  it('waits for the next one when after is left out', async () => {
    vi.useFakeTimers()
    const feed = createNotificationFeed(100, clock)
    feed.push(item('old'))
    const waiting = feed.wait(undefined, 1000)
    feed.push(item('new'))
    await expect(waiting).resolves.toMatchObject([{ id: 2, message: 'new' }])
  })

  it('resolves empty on timeout or abort, and stops listening', async () => {
    vi.useFakeTimers()
    const feed = createNotificationFeed(100, clock)
    const timedOut = feed.wait(undefined, 1000)
    vi.advanceTimersByTime(1000)
    await expect(timedOut).resolves.toEqual([])

    const controller = new AbortController()
    const aborted = feed.wait(undefined, 1000, controller.signal)
    controller.abort()
    await expect(aborted).resolves.toEqual([])

    const listener = vi.fn()
    feed.subscribe(listener)
    feed.push(item('x'))
    expect(listener).toHaveBeenCalledTimes(1)
  })
})
