import { describe, expect, it, vi } from 'vitest'

vi.mock('views/env', () => ({
  config: { get: vi.fn() },
  ROOT: process.cwd(),
}))

const loadedNpmPackageArg = (): string[] =>
  Object.keys(require.cache).filter((id) => /npm-package-arg[\\/]lib[\\/]npa\.js$/.test(id))

describe('plugin-manager npm utils lazy dependency', () => {
  it('does not load npm-package-arg until an install spec is resolved', async () => {
    vi.resetModules()

    const { resolveRegistryPluginSpec } = await import('../npm-utils')

    // Importing the module (which happens on startup via plugin discovery) must
    // not pull npm-package-arg into the renderer.
    expect(loadedNpmPackageArg()).toEqual([])

    const resolved = resolveRegistryPluginSpec('poi-plugin-example')
    expect(loadedNpmPackageArg()).not.toEqual([])
    expect(resolved).toEqual({
      packageName: 'poi-plugin-example',
      spec: 'poi-plugin-example',
    })
  })
})
