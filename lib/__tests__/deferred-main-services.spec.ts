import { describe, expect, it, vi } from 'vitest'

import { runMainService, scheduleDeferredMainServices } from '../deferred-main-services'

describe('deferred main services', () => {
  it('runs optional startup work only after the scheduled turn, in order', () => {
    const order: string[] = []
    let scheduled: (() => void) | undefined

    scheduleDeferredMainServices(
      {
        registerShortcuts: () => order.push('shortcuts'),
        createPlatformShortcuts: () => order.push('platform shortcuts'),
        initializeTouchbar: () => order.push('touchbar'),
        initializeAnalytics: () => order.push('analytics'),
        initializeMcpServer: () => order.push('mcp'),
      },
      (callback) => {
        scheduled = callback
      },
    )

    expect(order).toEqual([])
    expect(scheduled).toBeTypeOf('function')

    scheduled?.()

    expect(order).toEqual(['shortcuts', 'platform shortcuts', 'touchbar', 'analytics', 'mcp'])
  })

  it('keeps later services running when an optional service fails', () => {
    const order: string[] = []
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    let scheduled: (() => void) | undefined

    try {
      scheduleDeferredMainServices(
        {
          registerShortcuts: () => {
            throw new Error('shortcuts failed')
          },
          createPlatformShortcuts: () => order.push('platform shortcuts'),
          initializeAnalytics: () => order.push('analytics'),
        },
        (callback) => {
          scheduled = callback
        },
      )

      scheduled?.()

      expect(order).toEqual(['platform shortcuts', 'analytics'])
      expect(consoleError).toHaveBeenCalled()
    } finally {
      consoleError.mockRestore()
    }
  })

  it('isolates a standalone service such as tray initialization', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined)

    try {
      expect(() =>
        runMainService('tray', () => {
          throw new Error('tray failed')
        }),
      ).not.toThrow()
      expect(consoleError).toHaveBeenCalled()
    } finally {
      consoleError.mockRestore()
    }
  })
})
