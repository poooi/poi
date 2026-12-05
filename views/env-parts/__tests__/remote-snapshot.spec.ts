import { beforeEach, describe, expect, it, vi } from 'vitest'

const { mockRemoteRequire, mockRemoteStringify } = vi.hoisted(() => {
  const mockRemoteStringify = vi.fn((value: unknown) => JSON.stringify(value))
  const mockRemoteRequire = vi.fn(() => ({ remoteStringify: mockRemoteStringify }))
  return { mockRemoteRequire, mockRemoteStringify }
})

vi.mock('@electron/remote', () => ({
  require: mockRemoteRequire,
}))

import { remoteSnapshot } from '../remote-snapshot'

describe('remoteSnapshot', () => {
  beforeEach(() => {
    vi.clearAllMocks()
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

  it('preserves JSON values used by config and constants', () => {
    const constant = {
      thanksTo: [
        {
          name: 'KCwiki',
          extraCSS: { maxHeight: '100%', marginLeft: '5%' },
        },
      ],
    }

    expect(remoteSnapshot(constant)).toEqual(constant)
    expect(remoteSnapshot({ enabled: false, count: 0, empty: '', missing: null })).toEqual({
      enabled: false,
      count: 0,
      empty: '',
      missing: null,
    })
  })
})
