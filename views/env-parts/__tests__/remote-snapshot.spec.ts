import { beforeEach, describe, expect, it, vi } from 'vitest'

const { mockRemoteRequire, mockRemoteStringify, mockRemoteConfigStringify } = vi.hoisted(() => {
  const mockRemoteStringify = vi.fn()
  const mockRemoteConfigStringify = vi.fn()
  const mockRemoteRequire = vi.fn(() => ({
    remoteStringify: mockRemoteStringify,
    remoteConfigStringify: mockRemoteConfigStringify,
  }))
  return { mockRemoteRequire, mockRemoteStringify, mockRemoteConfigStringify }
})

vi.mock('@electron/remote', () => ({
  require: mockRemoteRequire,
}))

import { remoteConfigStringify, remoteStringify } from '../../../lib/utils'
import { remoteConfigSnapshot, remoteSnapshot } from '../remote-snapshot'

describe('remote snapshots', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockRemoteStringify.mockImplementation(remoteStringify)
    mockRemoteConfigStringify.mockImplementation(remoteConfigStringify)
  })

  it('serializes the proxied value in the main process and returns a plain copy', () => {
    const config = { poi: { appearance: { theme: 'dark' } }, proxy: { use: 'none' } }

    const snapshot = remoteSnapshot(config)

    expect(mockRemoteRequire).toHaveBeenCalledWith('./lib/utils')
    expect(mockRemoteStringify).toHaveBeenCalledWith(config)
    expect(snapshot).toEqual(config)
    expect(snapshot).not.toBe(config)
    expect(snapshot.poi).not.toBe(config.poi)
  })

  it('preserves JSON values used by constants and the default layout', () => {
    const constant = {
      thanksTo: [
        {
          name: 'KCwiki',
          extraCSS: { maxHeight: '100%', marginLeft: '5%' },
        },
      ],
    }

    expect(remoteSnapshot(constant)).toEqual(constant)
    expect(
      remoteSnapshot({
        sm: [{ i: 'teitoku-panel', x: 0, y: 0 }],
        lg: [{ i: 'task-panel', x: 0, y: 11 }],
      }),
    ).toEqual({
      sm: [{ i: 'teitoku-panel', x: 0, y: 0 }],
      lg: [{ i: 'task-panel', x: 0, y: 11 }],
    })
  })

  it('preserves own undefined config properties through the v8 snapshot', () => {
    const config = {
      plugin: { test: { existing: undefined } },
      entries: [undefined, 1],
    }

    const snapshot = remoteConfigSnapshot(config)

    expect(mockRemoteConfigStringify).toHaveBeenCalledWith(config)
    expect(Object.prototype.hasOwnProperty.call(snapshot.plugin.test, 'existing')).toBe(true)
    expect('existing' in snapshot.plugin.test).toBe(true)
    expect(snapshot.plugin.test.existing).toBeUndefined()
    expect(snapshot.entries).toHaveLength(2)
    expect(0 in snapshot.entries).toBe(true)
    expect(snapshot.entries[0]).toBeUndefined()
  })
})
