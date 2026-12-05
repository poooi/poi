import { beforeEach, describe, expect, it, vi } from 'vitest'

const { fixture, mockGet, mockRemoteRequire, mockRemoteConfigStringify } = vi.hoisted(() => {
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
  const mockRemoteConfigStringify = vi.fn()
  const mockRemoteRequire = vi.fn(() => ({
    remoteConfigStringify: mockRemoteConfigStringify,
  }))
  const mockGet = vi.fn(() => fixture)
  return { fixture, mockGet, mockRemoteRequire, mockRemoteConfigStringify }
})

vi.mock('views/env', () => ({
  config: { get: mockGet },
}))

vi.mock('@electron/remote', () => ({
  require: mockRemoteRequire,
}))

import { remoteConfigStringify } from '../../../../lib/utils'
import { createConfigAction } from '../../actions/config'

describe('config reducer initialization', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.clearAllMocks()
    mockRemoteConfigStringify.mockImplementation(remoteConfigStringify)
  })

  it('uses the serialized snapshot for its initial state', async () => {
    const { reducer } = await import('../index')

    expect(reducer(undefined, { type: '@@INIT' })).toEqual(fixture)
    expect(mockGet).toHaveBeenCalledWith('')
    expect(mockRemoteRequire).toHaveBeenCalledWith('./lib/utils')
    expect(mockRemoteConfigStringify).toHaveBeenCalledWith(fixture)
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
