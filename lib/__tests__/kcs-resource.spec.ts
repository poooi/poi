import fs from 'fs'
import os from 'os'
import path from 'path'
import { fileURLToPath } from 'url'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import type * as KcsResourceModule from '../kcs-resource'

interface BeforeRequestDetails {
  url: string
  resourceType: string
}

type BeforeRequestListener = (
  details: BeforeRequestDetails,
  callback: (response: { redirectURL?: string }) => void,
) => Promise<void> | void

type ProtocolHandler = (request: Request) => Promise<Response>

const mocks = vi.hoisted(() => ({
  cacheDir: '',
  beforeRequestListener: undefined as BeforeRequestListener | undefined,
  protocolHandler: undefined as ProtocolHandler | undefined,
  netFetch: vi.fn(async (fileUrl: string) => {
    const filePath = fileURLToPath(fileUrl)
    const content = await fs.promises.readFile(filePath)
    return new Response(content, { status: 200, statusText: 'OK' })
  }),
  sessionFetch: vi.fn(),
  registerSchemesAsPrivileged: vi.fn(),
}))

vi.mock('electron', () => ({
  net: {
    fetch: mocks.netFetch,
  },
  protocol: {
    registerSchemesAsPrivileged: mocks.registerSchemesAsPrivileged,
  },
  session: {
    defaultSession: {
      fetch: mocks.sessionFetch,
      webRequest: {
        onBeforeRequest: vi.fn((_filter: unknown, listener: BeforeRequestListener) => {
          mocks.beforeRequestListener = listener
        }),
      },
      protocol: {
        handle: vi.fn((_scheme: string, handler: ProtocolHandler) => {
          mocks.protocolHandler = handler
        }),
      },
    },
  },
}))

vi.mock('../config', () => ({
  default: {
    get: vi.fn((key: string, defaultValue?: string) =>
      key === 'poi.misc.cache.path' ? mocks.cacheDir : defaultValue,
    ),
  },
}))

vi.mock('../utils', () => ({
  warn: vi.fn(),
}))

const kcsResourcePath: {
  normalizeStaticResourcePathname: (pathname?: string) => string | undefined
  getKanColleRoot: (cacheDir: string) => string | undefined
  isPathWithinRoot: (targetPath: string, rootPath: string) => boolean
  isStaticResource: (pathname?: string) => boolean
  getCacheCandidatePaths: (cacheDir: string, pathname?: string) => string[]
  findHackFilePath: (cacheDir: string, pathname?: string) => string | undefined
} = require(path.join(global.ROOT, 'assets', 'js', 'kcs-resource-path'))

const resourceHack: {
  createResourceResolver: (remote: {
    require: (mod: string) => { get: (key: string, fallback?: string) => string }
    getGlobal: (name: string) => string
  }) => (absoluteUrl?: string) => string | undefined
} = require(path.join(global.ROOT, 'assets', 'js', 'resource-hack'))

let kcsResourceModule: typeof KcsResourceModule
let tempRoot: string
let cacheDir: string
let kanColleDir: string
let outsideFile: string
let siblingFile: string
let legitFile: string
let overriddenHackFile: string
let nestedKcs2File: string
let gadgetHackFile: string

beforeAll(async () => {
  tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'poi-kcs-resource-'))
  cacheDir = path.join(tempRoot, 'cache')
  kanColleDir = path.join(cacheDir, 'KanColle')
  mocks.cacheDir = cacheDir
  ;(global as typeof globalThis & { DEFAULT_CACHE_PATH: string }).DEFAULT_CACHE_PATH = cacheDir

  fs.mkdirSync(path.join(kanColleDir, 'kcs'), { recursive: true })
  fs.mkdirSync(path.join(kanColleDir, 'kcs2', 'resources', 'ship', 'full'), { recursive: true })
  fs.mkdirSync(path.join(kanColleDir, 'gadget_html5', 'js'), { recursive: true })

  outsideFile = path.join(tempRoot, 'outside-marker.txt')
  siblingFile = path.join(cacheDir, 'sibling-marker.txt')
  legitFile = path.join(kanColleDir, 'kcs', 'legit.txt')
  overriddenHackFile = path.join(kanColleDir, 'kcs', 'overridden.hack.txt')
  nestedKcs2File = path.join(kanColleDir, 'kcs2', 'resources', 'ship', 'full', '0001.png')
  gadgetHackFile = path.join(kanColleDir, 'gadget_html5', 'js', 'kcs_const.hack.js')

  fs.writeFileSync(outsideFile, 'OUTSIDE_SECRET')
  fs.writeFileSync(siblingFile, 'SIBLING_SECRET')
  fs.writeFileSync(legitFile, 'LEGIT_CONTENT')
  fs.writeFileSync(path.join(kanColleDir, 'kcs', 'overridden.txt'), 'ORIGIN_CONTENT')
  fs.writeFileSync(overriddenHackFile, 'HACKED_CONTENT')
  fs.writeFileSync(nestedKcs2File, 'PNG_BYTES')
  fs.writeFileSync(path.join(kanColleDir, 'gadget_html5', 'js', 'kcs_const.js'), 'ORIGIN_JS')
  fs.writeFileSync(gadgetHackFile, 'HACKED_JS')
  fs.writeFileSync(path.join(kanColleDir, 'kcs', 'hack-escape.txt'), 'FALLBACK_LEGIT')

  fs.symlinkSync(outsideFile, path.join(kanColleDir, 'kcs', 'link-marker.txt'))
  fs.symlinkSync(siblingFile, path.join(kanColleDir, 'kcs', 'link-sibling.txt'))
  fs.symlinkSync(legitFile, path.join(kanColleDir, 'kcs', 'link-inside.txt'))
  fs.symlinkSync(outsideFile, path.join(kanColleDir, 'kcs', 'hack-escape.hack.txt'))

  kcsResourceModule = await import('../kcs-resource')
  kcsResourceModule.registerKcsResourceProtocol()
})

afterAll(() => {
  if (tempRoot) {
    fs.rmSync(tempRoot, { recursive: true, force: true })
  }
})

beforeEach(() => {
  mocks.cacheDir = cacheDir
  mocks.netFetch.mockClear()
  mocks.sessionFetch.mockClear()
})

describe('kcs-resource-path', () => {
  describe('isStaticResource', () => {
    it('accepts canonical /kcs/, /kcs2/, and /gadget_html5/ paths', () => {
      expect(kcsResourcePath.isStaticResource('/kcs/legit.txt')).toBe(true)
      expect(kcsResourcePath.isStaticResource('/kcs2/resources/ship/full/0001.png')).toBe(true)
      expect(kcsResourcePath.isStaticResource('/gadget_html5/js/kcs_const.js')).toBe(true)
    })

    it('rejects traversal segments, non-canonical paths, backslashes, null bytes, and invalid prefixes', () => {
      expect(kcsResourcePath.isStaticResource('/kcs/../../sibling-marker.txt')).toBe(false)
      expect(kcsResourcePath.isStaticResource('/kcs/../../../outside-marker.txt')).toBe(false)
      expect(kcsResourcePath.isStaticResource('/kcs/sub/../legit.txt')).toBe(false)
      expect(kcsResourcePath.isStaticResource('/kcs/./legit.txt')).toBe(false)
      expect(kcsResourcePath.isStaticResource('/kcs//legit.txt')).toBe(false)
      expect(kcsResourcePath.isStaticResource('/kcs/..\\..\\sibling-marker.txt')).toBe(false)
      expect(kcsResourcePath.isStaticResource('/kcs/sub\\legit.txt')).toBe(false)
      expect(kcsResourcePath.isStaticResource('/kcs/legit.txt\0.png')).toBe(false)
      expect(kcsResourcePath.isStaticResource('/kcs/')).toBe(false)
      expect(kcsResourcePath.isStaticResource('/kcs/sub/')).toBe(false)
      expect(kcsResourcePath.isStaticResource('/other/legit.txt')).toBe(false)
      expect(kcsResourcePath.isStaticResource('')).toBe(false)
      // @ts-expect-error non-string input guard
      expect(kcsResourcePath.isStaticResource(null)).toBe(false)
    })
  })

  describe('getCacheCandidatePaths', () => {
    it('returns [.hack.<ext>, origin] paths contained under <cacheDir>/KanColle/', () => {
      const [hacked, origin] = kcsResourcePath.getCacheCandidatePaths(cacheDir, '/kcs/legit.txt')
      expect(hacked).toBe(path.resolve(kanColleDir, 'kcs', 'legit.hack.txt'))
      expect(origin).toBe(path.resolve(kanColleDir, 'kcs', 'legit.txt'))
    })

    it('keeps extensionless files inside KanColle even when cacheDir contains dots', () => {
      const dottedCache = path.join(tempRoot, 'cache.with.dots')
      const [hacked, origin] = kcsResourcePath.getCacheCandidatePaths(dottedCache, '/kcs/noext')
      expect(hacked).toBe(path.resolve(dottedCache, 'KanColle', 'kcs', 'noext.hack'))
      expect(origin).toBe(path.resolve(dottedCache, 'KanColle', 'kcs', 'noext'))
    })

    it('returns an empty array for traversal, backslashes, null bytes, or empty cacheDir', () => {
      expect(
        kcsResourcePath.getCacheCandidatePaths(cacheDir, '/kcs/../../sibling-marker.txt'),
      ).toEqual([])
      expect(
        kcsResourcePath.getCacheCandidatePaths(cacheDir, '/kcs/..\\..\\sibling-marker.txt'),
      ).toEqual([])
      expect(kcsResourcePath.getCacheCandidatePaths(cacheDir, '/kcs/legit.txt\0.png')).toEqual([])
      expect(kcsResourcePath.getCacheCandidatePaths('', '/kcs/legit.txt')).toEqual([])
    })
  })

  describe('findHackFilePath', () => {
    it('prefers .hack.* overrides and falls back to plain cached files inside KanColle/', () => {
      expect(kcsResourcePath.findHackFilePath(cacheDir, '/kcs/overridden.txt')).toBe(
        fs.realpathSync(overriddenHackFile),
      )
      expect(kcsResourcePath.findHackFilePath(cacheDir, '/kcs/legit.txt')).toBe(
        fs.realpathSync(legitFile),
      )
      expect(kcsResourcePath.findHackFilePath(cacheDir, '/kcs2/resources/ship/full/0001.png')).toBe(
        fs.realpathSync(nestedKcs2File),
      )
    })

    it('allows symlinks whose canonical target remains inside KanColle/', () => {
      expect(kcsResourcePath.findHackFilePath(cacheDir, '/kcs/link-inside.txt')).toBe(
        fs.realpathSync(legitFile),
      )
    })

    it('rejects traversal paths, sibling files, and symlinks pointing outside KanColle/', () => {
      expect(
        kcsResourcePath.findHackFilePath(cacheDir, '/kcs/../../sibling-marker.txt'),
      ).toBeUndefined()
      expect(
        kcsResourcePath.findHackFilePath(cacheDir, '/kcs/../../../outside-marker.txt'),
      ).toBeUndefined()
      expect(
        kcsResourcePath.findHackFilePath(cacheDir, '/kcs/..\\..\\sibling-marker.txt'),
      ).toBeUndefined()
      expect(kcsResourcePath.findHackFilePath(cacheDir, '/kcs/legit.txt\0.png')).toBeUndefined()
      expect(kcsResourcePath.findHackFilePath(cacheDir, '/kcs/link-marker.txt')).toBeUndefined()
      expect(kcsResourcePath.findHackFilePath(cacheDir, '/kcs/link-sibling.txt')).toBeUndefined()
    })

    it('skips an escaping .hack.* symlink and falls back to the legitimate origin file', () => {
      expect(kcsResourcePath.findHackFilePath(cacheDir, '/kcs/hack-escape.txt')).toBe(
        fs.realpathSync(path.join(kanColleDir, 'kcs', 'hack-escape.txt')),
      )
    })
  })
})

describe('createResourceResolver', () => {
  const createResolver = () =>
    resourceHack.createResourceResolver({
      require: () => ({
        get: () => cacheDir,
      }),
      getGlobal: () => cacheDir,
    })

  it('resolves legitimate cached and hacked resources to poi-cache:// URLs', () => {
    const resolveHackedResource = createResolver()
    expect(resolveHackedResource('https://example.invalid/kcs/legit.txt')).toBe(
      'poi-cache://resource/kcs/legit.txt',
    )
    expect(resolveHackedResource('https://example.invalid/kcs2/resources/ship/full/0001.png')).toBe(
      'poi-cache://resource/kcs2/resources/ship/full/0001.png',
    )
  })

  it('returns undefined for encoded traversal, sibling probes, backslashes, null bytes, and outside symlinks', () => {
    const resolveHackedResource = createResolver()
    expect(
      resolveHackedResource('https://example.invalid/kcs/..%2F..%2F..%2Foutside-marker.txt'),
    ).toBeUndefined()
    expect(
      resolveHackedResource('https://example.invalid/kcs/..%2F..%2Fsibling-marker.txt'),
    ).toBeUndefined()
    expect(
      resolveHackedResource('https://example.invalid/kcs/..%5C..%5Csibling-marker.txt'),
    ).toBeUndefined()
    expect(resolveHackedResource('https://example.invalid/kcs/legit.txt%00.png')).toBeUndefined()
    expect(resolveHackedResource('https://example.invalid/kcs/%E0%A4%A')).toBeUndefined()
    expect(resolveHackedResource('https://example.invalid/kcs/link-marker.txt')).toBeUndefined()
    expect(resolveHackedResource('https://example.invalid/kcs/link-sibling.txt')).toBeUndefined()
  })
})

describe('registerKcsResourceProtocol', () => {
  it('serves legitimate files inside KanColle/ with HTTP 200 and Access-Control-Allow-Origin: *', async () => {
    expect(mocks.protocolHandler).toBeDefined()
    const response = await mocks.protocolHandler!(new Request('poi-cache://resource/kcs/legit.txt'))
    expect(response.status).toBe(200)
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe('*')
    expect(response.headers.get('Content-Type')).toContain('text/plain')
    expect(await response.text()).toBe('LEGIT_CONTENT')
  })

  it('serves .hack.* override when present', async () => {
    const response = await mocks.protocolHandler!(
      new Request('poi-cache://resource/kcs/overridden.txt'),
    )
    expect(response.status).toBe(200)
    expect(await response.text()).toBe('HACKED_CONTENT')
  })

  it('returns uniform HTTP 404 for sibling reads, outside traversal probes, backslashes, null bytes, and symlinks', async () => {
    const handler = mocks.protocolHandler!
    const blockedUrls = [
      'poi-cache://resource/kcs/..%2F..%2Fsibling-marker.txt',
      'poi-cache://resource/kcs/..%2F..%2F..%2Foutside-marker.txt',
      'poi-cache://resource/kcs/..%2F..%2F..%2Fnonexistent-outside.txt',
      'poi-cache://resource/kcs/..%5C..%5Csibling-marker.txt',
      'poi-cache://resource/kcs/legit.txt%00.png',
      'poi-cache://resource/kcs/%E0%A4%A',
      'poi-cache://resource/kcs/link-marker.txt',
      'poi-cache://resource/kcs/link-sibling.txt',
      'poi-cache://resource/kcs/missing.txt',
    ]

    for (const url of blockedUrls) {
      const response = await handler(new Request(url))
      expect(response.status, `expected 404 for ${url}`).toBe(404)
    }
    expect(mocks.netFetch).not.toHaveBeenCalled()
  })

  it('blocks traversal and symlink redirects in onBeforeRequest while redirecting legitimate assets', async () => {
    const listener = mocks.beforeRequestListener!
    const runBeforeRequest = (url: string, resourceType: string) =>
      new Promise<{ redirectURL?: string }>((resolve) => {
        void listener({ url, resourceType }, resolve)
      })

    expect(
      await runBeforeRequest('https://example.invalid/kcs/..%2F..%2Fsibling-marker.txt', 'media'),
    ).toEqual({})
    expect(
      await runBeforeRequest(
        'https://example.invalid/kcs/..%2F..%2F..%2Foutside-marker.txt',
        'media',
      ),
    ).toEqual({})
    expect(
      await runBeforeRequest('https://example.invalid/kcs/link-marker.txt', 'stylesheet'),
    ).toEqual({})
    expect(await runBeforeRequest('https://example.invalid/kcs/legit.txt', 'stylesheet')).toEqual({
      redirectURL: 'poi-cache://resource/kcs/legit.txt',
    })
    expect(
      await runBeforeRequest('https://example.invalid/gadget_html5/js/kcs_const.js', 'script'),
    ).toEqual({
      redirectURL: 'poi-cache://resource/gadget_html5/js/kcs_const.js',
    })
  })
})

describe('readKcsResource and readKcsResourceOverride', () => {
  it('reads legitimate cached resources and overrides inside KanColle/', async () => {
    const origin = await kcsResourceModule.readKcsResource('/kcs/legit.txt')
    expect(origin?.toString()).toBe('LEGIT_CONTENT')

    const override = await kcsResourceModule.readKcsResourceOverride('/kcs/overridden.txt')
    expect(override?.toString()).toBe('HACKED_CONTENT')
  })

  it('rejects traversal paths and outside symlinks', async () => {
    expect(await kcsResourceModule.readKcsResource('/kcs/../../sibling-marker.txt')).toBeUndefined()
    expect(
      await kcsResourceModule.readKcsResource('/kcs/../../../outside-marker.txt'),
    ).toBeUndefined()
    expect(await kcsResourceModule.readKcsResource('/kcs/link-marker.txt')).toBeUndefined()
    expect(
      await kcsResourceModule.readKcsResourceOverride('/kcs/../../sibling-marker.txt'),
    ).toBeUndefined()
    expect(await kcsResourceModule.readKcsResourceOverride('/kcs/hack-escape.txt')).toBeUndefined()
  })
})
