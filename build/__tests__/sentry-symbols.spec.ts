import path from 'node:path'
import { describe, expect, it, vi } from 'vitest'

import {
  RECOMMENDED_PROJECT_SETTINGS,
  SYMBOL_TARGETS,
  createSentryCli,
  downloadSymbols,
  getElectronVersion,
  syncProjectSettings,
  uploadSymbols,
} from '../sentry-symbols.js'

describe('build/sentry-symbols', () => {
  it('targets darwin, win32, and linux across both x64 and arm64 and omits win32/ia32', () => {
    expect(SYMBOL_TARGETS).toEqual([
      { platform: 'darwin', arch: 'x64', artifactSuffix: 'dsym', difType: 'dsym' },
      { platform: 'darwin', arch: 'arm64', artifactSuffix: 'dsym', difType: 'dsym' },
      { platform: 'win32', arch: 'x64', artifactSuffix: 'symbols', difType: 'breakpad' },
      { platform: 'win32', arch: 'arm64', artifactSuffix: 'symbols', difType: 'breakpad' },
      { platform: 'linux', arch: 'x64', artifactSuffix: 'symbols', difType: 'breakpad' },
      { platform: 'linux', arch: 'arm64', artifactSuffix: 'symbols', difType: 'breakpad' },
    ])

    expect(SYMBOL_TARGETS.map((target) => target.arch)).not.toContain('ia32')
  })

  it('extracts electron version from package.json devDependencies or dependencies', () => {
    expect(getElectronVersion({ devDependencies: { electron: '45.8.0' } })).toBe('45.8.0')
    expect(getElectronVersion({ dependencies: { electron: '^v45.8.0-beta.1' } })).toBe(
      '45.8.0-beta.1',
    )
    expect(getElectronVersion({})).toBe(false)
    expect(getElectronVersion(null)).toBe(false)
  })

  it('downloads symbols via @electron/get downloadArtifact', async () => {
    const downloadArtifact = vi
      .fn()
      .mockResolvedValue('/tmp/cache/electron-v45.8.0-win32-arm64-symbols.zip')

    const zipPath = await downloadSymbols(
      {
        version: '45.8.0',
        platform: 'win32',
        arch: 'arm64',
        artifactSuffix: 'symbols',
        cacheRoot: '/tmp/cache',
      },
      async () => ({ downloadArtifact }),
    )

    expect(zipPath).toBe('/tmp/cache/electron-v45.8.0-win32-arm64-symbols.zip')
    expect(downloadArtifact).toHaveBeenCalledWith({
      version: '45.8.0',
      artifactName: 'electron',
      platform: 'win32',
      arch: 'arm64',
      artifactSuffix: 'symbols',
      cacheRoot: '/tmp/cache',
    })
  })

  it('uploads debug files for every shipped platform/arch target', async () => {
    const downloadFn = vi.fn(async ({ version, platform, arch, artifactSuffix }) =>
      path.join('/tmp/symbols', `electron-v${version}-${platform}-${arch}-${artifactSuffix}.zip`),
    )
    const sentryCli = {
      execute: vi.fn().mockResolvedValue('ok'),
    }

    const uploaded = await uploadSymbols({
      version: '45.8.0',
      cacheRoot: '/tmp/symbols',
      downloadFn,
      sentryCli,
    })

    expect(uploaded).toHaveLength(6)
    expect(downloadFn).toHaveBeenCalledTimes(6)
    expect(sentryCli.execute).toHaveBeenCalledTimes(6)
    expect(sentryCli.execute).toHaveBeenNthCalledWith(
      1,
      [
        'debug-files',
        'upload',
        '-t',
        'dsym',
        path.join('/tmp/symbols', 'electron-v45.8.0-darwin-x64-dsym.zip'),
      ],
      true,
    )
    expect(sentryCli.execute).toHaveBeenNthCalledWith(
      2,
      [
        'debug-files',
        'upload',
        '-t',
        'dsym',
        path.join('/tmp/symbols', 'electron-v45.8.0-darwin-arm64-dsym.zip'),
      ],
      true,
    )
    expect(sentryCli.execute).toHaveBeenNthCalledWith(
      4,
      [
        'debug-files',
        'upload',
        '-t',
        'breakpad',
        path.join('/tmp/symbols', 'electron-v45.8.0-win32-arm64-symbols.zip'),
      ],
      true,
    )
    expect(sentryCli.execute).toHaveBeenNthCalledWith(
      6,
      [
        'debug-files',
        'upload',
        '-t',
        'breakpad',
        path.join('/tmp/symbols', 'electron-v45.8.0-linux-arm64-symbols.zip'),
      ],
      true,
    )
  })

  it('throws when electron version cannot be detected', async () => {
    await expect(
      uploadSymbols({
        version: false,
        sentryCli: { execute: vi.fn() },
      }),
    ).rejects.toThrow('Cannot detect electron version')
  })

  it('instantiates SentryCli without properties file when sentry.properties is absent', () => {
    const calls: unknown[][] = []
    class FakeSentryCli {
      constructor(...args: unknown[]) {
        calls.push(args)
      }
    }

    createSentryCli(FakeSentryCli, '/nonexistent/sentry.properties')
    expect(calls).toEqual([[]])
  })

  it('syncs recommended Sentry builtinSymbolSources and storeCrashReports via API', async () => {
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        builtinSymbolSources: ['electron', 'microsoft'],
        storeCrashReports: 1,
      }),
    })

    const updated = await syncProjectSettings({
      authToken: 'test-token',
      org: 'poi',
      project: 'poi',
      baseUrl: 'https://sentry.io/',
      fetchImpl,
    })

    expect(RECOMMENDED_PROJECT_SETTINGS).toEqual({
      builtinSymbolSources: ['electron', 'microsoft'],
      storeCrashReports: 1,
    })
    expect(updated).toEqual({
      builtinSymbolSources: ['electron', 'microsoft'],
      storeCrashReports: 1,
    })
    expect(fetchImpl).toHaveBeenCalledWith('https://sentry.io/api/0/projects/poi/poi/', {
      method: 'PUT',
      headers: {
        Authorization: 'Bearer test-token',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        builtinSymbolSources: ['electron', 'microsoft'],
        storeCrashReports: 1,
      }),
    })
  })
})
