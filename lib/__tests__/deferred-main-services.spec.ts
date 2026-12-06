import { describe, expect, it, vi } from 'vitest'

import { scheduleDeferredMainServices } from '../deferred-main-services'

describe('deferred main services', () => {
  it('runs optional startup work only after the scheduled turn, in order', () => {
    const order: string[] = []
    let scheduled: (() => void) | undefined

    scheduleDeferredMainServices(
      {
        initializeTray: () => order.push('tray'),
        registerShortcuts: () => order.push('shortcuts'),
        createPlatformShortcuts: () => order.push('platform shortcuts'),
        initializeTouchbar: () => order.push('touchbar'),
        initializeAnalytics: () => order.push('analytics'),
      },
      (callback) => {
        scheduled = callback
      },
    )

    expect(order).toEqual([])
    expect(scheduled).toBeTypeOf('function')

    scheduled?.()

    expect(order).toEqual(['tray', 'shortcuts', 'platform shortcuts', 'touchbar', 'analytics'])
  })

  it('keeps later services running when an optional service fails', () => {
    const order: string[] = []
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    let scheduled: (() => void) | undefined

    try {
      scheduleDeferredMainServices(
        {
          initializeTray: () => {
            throw new Error('tray failed')
          },
          registerShortcuts: () => order.push('shortcuts'),
          initializeAnalytics: () => order.push('analytics'),
        },
        (callback) => {
          scheduled = callback
        },
      )

      scheduled?.()

      expect(order).toEqual(['shortcuts', 'analytics'])
      expect(consoleError).toHaveBeenCalled()
    } finally {
      consoleError.mockRestore()
    }
  })
})
