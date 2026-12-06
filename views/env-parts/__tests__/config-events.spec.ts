import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

type Listener = (...args: unknown[]) => void

const remote = vi.hoisted(() => {
  const listeners = new Map<string, Set<Listener>>()
  const addListener = vi.fn((event: string, listener: Listener) => {
    const eventListeners = listeners.get(event) ?? new Set<Listener>()
    eventListeners.add(listener)
    listeners.set(event, eventListeners)
  })
  const removeListener = vi.fn((event: string, listener: Listener) => {
    listeners.get(event)?.delete(listener)
  })
  const config = { addListener, removeListener }
  const emit = (event: string, ...args: unknown[]): void => {
    for (const listener of [...(listeners.get(event) ?? [])]) {
      listener(...args)
    }
  }
  const listenerCount = (event: string): number => listeners.get(event)?.size ?? 0
  const reset = (): void => {
    listeners.clear()
    addListener.mockClear()
    removeListener.mockClear()
  }

  return { config, emit, listenerCount, reset }
})

vi.mock('../config', () => ({ config: remote.config }))

const unloadListeners: Array<() => void> = []

beforeEach(() => {
  vi.resetModules()
  remote.reset()
  unloadListeners.length = 0
  vi.stubGlobal('window', {
    addEventListener: vi.fn((event: string, listener: () => void) => {
      if (event === 'unload') unloadListeners.push(listener)
    }),
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('renderer config event bridge', () => {
  it('shares one remote listener per event across host and portal subscribers', async () => {
    const { subscribeConfigSet } = await import('../config-events')
    const calls: string[] = []

    subscribeConfigSet((path) => calls.push(`store:${path}`))
    subscribeConfigSet((path) => calls.push(`service:${path}`))
    subscribeConfigSet((path) => calls.push(`portal:${path}`))

    expect(remote.config.addListener).toHaveBeenCalledTimes(1)
    expect(remote.config.addListener).toHaveBeenCalledWith('config.set', expect.any(Function))
    expect(remote.listenerCount('config.set')).toBe(1)

    remote.emit('config.set', 'poi.appearance.theme', 'light')

    expect(calls).toEqual([
      'store:poi.appearance.theme',
      'service:poi.appearance.theme',
      'portal:poi.appearance.theme',
    ])
  })

  it('subscribes to both events once for a change subscriber', async () => {
    const { subscribeConfigChange } = await import('../config-events')
    const onChange = vi.fn()

    const unsubscribe = subscribeConfigChange(onChange)

    expect(remote.config.addListener).toHaveBeenCalledTimes(2)
    expect(remote.listenerCount('config.set')).toBe(1)
    expect(remote.listenerCount('config.delete')).toBe(1)

    remote.emit('config.set', 'poi.appearance.resourceIcons', 'svg')
    remote.emit('config.delete', 'poi.appearance.resourceIcons')

    expect(onChange).toHaveBeenNthCalledWith(1, 'poi.appearance.resourceIcons', 'svg')
    expect(onChange).toHaveBeenNthCalledWith(2, 'poi.appearance.resourceIcons')

    unsubscribe()

    expect(remote.listenerCount('config.set')).toBe(0)
    expect(remote.listenerCount('config.delete')).toBe(0)
    expect(remote.config.removeListener).toHaveBeenCalledTimes(2)
  })

  it('keeps the last local subscriber until it is removed, then detaches the remote listener', async () => {
    const { subscribeConfigDelete } = await import('../config-events')
    const first = vi.fn()
    const second = vi.fn()

    const unsubscribeFirst = subscribeConfigDelete(first)
    const unsubscribeSecond = subscribeConfigDelete(second)

    expect(remote.listenerCount('config.delete')).toBe(1)

    unsubscribeFirst()
    expect(remote.listenerCount('config.delete')).toBe(1)
    expect(remote.config.removeListener).not.toHaveBeenCalled()

    unsubscribeSecond()
    unsubscribeSecond()
    expect(remote.listenerCount('config.delete')).toBe(0)
    expect(remote.config.removeListener).toHaveBeenCalledTimes(1)
  })

  it('isolates subscriber exceptions and keeps delivering to later subscribers', async () => {
    const { subscribeConfigSet } = await import('../config-events')
    const failure = new Error('listener failed')
    const healthy = vi.fn()
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined)

    subscribeConfigSet(() => {
      throw failure
    })
    subscribeConfigSet(healthy)

    remote.emit('config.set', 'poi.layout.mode', 'vertical')

    expect(healthy).toHaveBeenCalledWith('poi.layout.mode', 'vertical')
    expect(consoleError).toHaveBeenCalledWith('Error in config.set listener', failure)

    remote.emit('config.set', 'poi.layout.mode', 'horizontal')
    expect(healthy).toHaveBeenLastCalledWith('poi.layout.mode', 'horizontal')
  })

  it('allows a subscriber to unsubscribe while a reentrant event is delivered', async () => {
    const { subscribeConfigSet } = await import('../config-events')
    const order: string[] = []
    let unsubscribeFirst: () => void = () => undefined

    unsubscribeFirst = subscribeConfigSet((path, value) => {
      order.push(`first:${path}:${String(value)}`)
      if (value === 1) {
        remote.emit('config.set', 'nested', 2)
        unsubscribeFirst()
      }
    })
    subscribeConfigSet((path, value) => {
      order.push(`second:${path}:${String(value)}`)
    })

    remote.emit('config.set', 'outer', 1)

    expect(order).toEqual(['first:outer:1', 'first:nested:2', 'second:nested:2', 'second:outer:1'])

    order.length = 0
    remote.emit('config.set', 'after', 3)
    expect(order).toEqual(['second:after:3'])
  })

  it('releases the remote listeners when the renderer unloads', async () => {
    const { subscribeConfigDelete, subscribeConfigSet } = await import('../config-events')

    subscribeConfigSet(vi.fn())
    subscribeConfigDelete(vi.fn())

    expect(remote.listenerCount('config.set')).toBe(1)
    expect(remote.listenerCount('config.delete')).toBe(1)

    for (const listener of unloadListeners) listener()

    expect(remote.listenerCount('config.set')).toBe(0)
    expect(remote.listenerCount('config.delete')).toBe(0)
    expect(remote.config.removeListener).toHaveBeenCalledTimes(2)
  })
})
