import { afterEach, describe, expect, it, vi } from 'vitest'

import { createPluginContext, runPluginHook } from '../context'

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('createPluginContext', () => {
  it('aborts the signal and runs disposers in reverse order', async () => {
    const { context, dispose } = createPluginContext('poi-plugin-a')
    const order: string[] = []
    context.onDispose(() => order.push('first'))
    context.onDispose(async () => {
      await Promise.resolve()
      order.push('second')
    })

    const target = new EventTarget()
    const listener = vi.fn()
    target.addEventListener('ping', listener, { signal: context.signal })

    await dispose()

    expect(context.signal.aborted).toBe(true)
    expect(order).toEqual(['second', 'first'])
    target.dispatchEvent(new Event('ping'))
    expect(listener).not.toHaveBeenCalled()
  })

  it('keeps disposing after one disposer throws, and only once', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { context, dispose } = createPluginContext('poi-plugin-a')
    const after = vi.fn()
    context.onDispose(after)
    context.onDispose(() => {
      throw new Error('cleanup failed')
    })

    await dispose()
    await dispose()

    expect(after).toHaveBeenCalledTimes(1)
    expect(console.error).toHaveBeenCalledTimes(1)
  })

  it('runs a disposer registered after unload right away', async () => {
    const { context, dispose } = createPluginContext('poi-plugin-a')
    await dispose()

    const late = vi.fn()
    context.onDispose(late)
    expect(late).toHaveBeenCalledTimes(1)
  })
})

describe('runPluginHook', () => {
  it('waits for an async hook and logs its rejection', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    let settled = false
    await runPluginHook('poi-plugin-a', 'pluginWillUnload', async () => {
      await Promise.resolve()
      settled = true
      throw new Error('boom')
    })

    expect(settled).toBe(true)
    expect(console.error).toHaveBeenCalledTimes(1)
  })

  it('gives up on a hook that never settles', async () => {
    vi.useFakeTimers()
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)

    const pending = runPluginHook('poi-plugin-a', 'pluginWillUnload', () => new Promise(() => {}))
    await vi.advanceTimersByTimeAsync(3000)
    await pending

    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('did not settle'))
  })
})
