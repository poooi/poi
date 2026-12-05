import { beforeEach, describe, expect, it, vi } from 'vitest'

const { fixture, mockGet, mockRemoteRequire, mockRemoteStringify } = vi.hoisted(() => {
  const fixture = {
    poi: {
      appearance: {
        theme: 'dark',
      },
      layout: {
        mode: 'horizontal',
      },
    },
    proxy: {
      use: 'none',
    },
    packageManager: {
      enableAutoUpdate: true,
    },
    plugin: {},
  }
  const mockRemoteStringify = vi.fn(() => JSON.stringify(fixture))
  const mockRemoteRequire = vi.fn(() => ({ remoteStringify: mockRemoteStringify }))
  const mockGet = vi.fn(() => fixture)
  return { fixture, mockGet, mockRemoteRequire, mockRemoteStringify }
})

vi.mock('views/env', () => ({
  config: { get: mockGet },
}))

vi.mock('@electron/remote', () => ({
  require: mockRemoteRequire,
}))

import { createConfigAction } from '../../actions/config'

describe('config reducer initialization', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.clearAllMocks()
  })

  it('uses the serialized snapshot for its initial state', async () => {
    const { reducer } = await import('../index')

    expect(reducer(undefined, { type: '@@INIT' })).toEqual(fixture)
    expect(mockGet).toHaveBeenCalledWith('')
    expect(mockRemoteRequire).toHaveBeenCalledWith('./lib/utils')
    expect(mockRemoteStringify).toHaveBeenCalledWith(fixture)
  })

  it('still applies live config changes after initialization', async () => {
    const { reducer } = await import('../index')
    const next = reducer(
      reducer(undefined, { type: '@@INIT' }),
      createConfigAction({ path: 'plugin.example', value: { enable: true } }),
    )

    expect(next.plugin.example).toEqual({ enable: true })
  })
})
