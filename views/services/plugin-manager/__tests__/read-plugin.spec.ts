import fs from 'fs-extra'
import os from 'os'
import path from 'path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const root = { path: '' }

describe('bundled plugin metadata', () => {
  let pluginRoot: string

  beforeEach(async () => {
    root.path = process.cwd()
    pluginRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'poi-read-plugin-'))
    vi.resetModules()
    vi.stubGlobal('window', { language: 'en-US', POI_VERSION: '12.0.0' })

    vi.doMock('views/env', () => ({
      ROOT: root.path,
      config: { get: vi.fn((_key: string, fallback?: unknown) => fallback) },
    }))
    vi.doMock('@electron/remote', () => ({
      require: () => ({ error: vi.fn() }),
    }))
    vi.doMock('@skagami/react-fontawesome', () => ({ default: () => null }))
    vi.doMock('views/components/etc/markdown', () => ({ Markdown: () => null }))
    vi.doMock('../plugin-i18n', () => ({ updateI18n: (plugin: unknown) => plugin }))
    vi.doMock('fs-extra', async () => {
      const actual = await vi.importActual<typeof fs>('fs-extra')
      return {
        ...actual,
        readJson: vi.fn(actual.readJson),
        realpathSync: actual.realpathSync,
        lstatSync: actual.lstatSync,
      }
    })
  })

  afterEach(async () => {
    vi.doUnmock('views/env')
    vi.doUnmock('@electron/remote')
    vi.doUnmock('@skagami/react-fontawesome')
    vi.doUnmock('views/components/etc/markdown')
    vi.doUnmock('../plugin-i18n')
    vi.doUnmock('fs-extra')
    vi.unstubAllGlobals()
    await fs.remove(pluginRoot)
  })

  it('reads assets/data/plugin.json once for every discovered plugin', async () => {
    for (const name of ['poi-plugin-a', 'poi-plugin-b']) {
      const directory = path.join(pluginRoot, name)
      await fs.ensureDir(directory)
      await fs.writeJson(path.join(directory, 'package.json'), {
        name,
        version: '1.0.0',
      })
    }

    const { readPlugin } = await import('../read-plugin')
    const { readJson } = await import('fs-extra')
    const readJsonMock = vi.mocked(readJson)

    await readPlugin(path.join(pluginRoot, 'poi-plugin-a'))
    await readPlugin(path.join(pluginRoot, 'poi-plugin-b'))

    const metadataReads = readJsonMock.mock.calls.filter(([filePath]) =>
      String(filePath).endsWith(path.join('assets', 'data', 'plugin.json')),
    )
    expect(metadataReads).toHaveLength(1)
  })
})
