import type { Mime } from 'mime'

import { net, protocol, session } from 'electron'
import { constants, promises as fsp } from 'fs'
import path from 'path'
import { pathToFileURL } from 'url'

import config from './config'
import { warn } from './utils'

// Shared, plain-JS cache-path logic (also used by the webview preload's isolated world).
// Required by absolute path because the main process only babel-registers .es/.ts/.tsx.
const kcsResourcePath: {
  getKanColleRoot: (cacheDir: string) => string | undefined
  isPathWithinRoot: (targetPath: string, rootPath: string) => boolean
  isStaticResource: (pathname?: string) => boolean
  getCacheCandidatePaths: (cacheDir: string, pathname?: string) => string[]
} = require(path.join(ROOT, 'assets', 'js', 'kcs-resource-path'))

const { getKanColleRoot, isPathWithinRoot, isStaticResource, getCacheCandidatePaths } =
  kcsResourcePath

// Privileged scheme used to serve hacked/cached KanColle assets to the game page. `secure`
// + `bypassCSP` let it load into the https game page without mixed-content/CSP blocks, and
// `corsEnabled` (paired with the ACAO header below) keeps the game canvas untainted so
// canvas-based screenshots keep working.
const SCHEME = 'poi-cache'

// Set Content-Type explicitly rather than relying on net.fetch's file:// inference, so served
// assets always carry a usable type. `mime` v4 is ESM-only; load it via native dynamic import
// (babel keeps import() for poi's own files) and cache the instance.
let mimePromise: Promise<Mime> | undefined
const getMime = () => {
  if (!mimePromise) {
    mimePromise = import('mime').then((m) => m.default)
  }
  return mimePromise
}

// Resource types that may be swapped here. Images are excluded: they are handled page-side
// (resource-hack.js) where `crossOrigin` can be set so the game's WebGL canvas stays
// untainted. `xhr`/documents are excluded too — the gadget login flow evals XHR bodies, so
// serving a cached file there breaks login.
const HACKABLE_RESOURCE_TYPES = new Set(['stylesheet', 'media', 'font', 'script'])
// `script` only accepts explicit `.hack.*` overrides, never the plain cached origin file:
// scripts are version-pinned (main.js?version=...) and the gadget login does script-based
// RPC under /gadget_html5/, so serving a stale/wrong cached script breaks login (the page
// evals it → SyntaxError). A `.hack.js` is a deliberate, version-independent user override.
const OVERRIDE_ONLY_RESOURCE_TYPES = new Set(['script'])

const getCacheDir = () => config.get('poi.misc.cache.path', DEFAULT_CACHE_PATH)

const resolveContainedRealpathAsync = async (
  cacheDir: string,
  candidatePath: string,
  realKanColleRoot?: string,
): Promise<string | undefined> => {
  const kanColleRoot = getKanColleRoot(cacheDir)
  if (!kanColleRoot || !isPathWithinRoot(candidatePath, kanColleRoot)) {
    return undefined
  }
  try {
    const resolvedRealRoot = realKanColleRoot ?? (await fsp.realpath(kanColleRoot))
    const realCandidate = await fsp.realpath(candidatePath)
    if (!isPathWithinRoot(realCandidate, resolvedRealRoot)) {
      return undefined
    }
    return realCandidate
  } catch (_e) {
    return undefined
  }
}

export const readKcsResource = async (
  pathname: string,
  serverIp?: string,
): Promise<Buffer | undefined> => {
  if (!isStaticResource(pathname)) {
    return undefined
  }

  const cacheDir = getCacheDir()
  const [, originFilePath] = getCacheCandidatePaths(cacheDir, pathname)
  if (!originFilePath) {
    return undefined
  }

  const resolvedOriginFilePath = await resolveContainedRealpathAsync(cacheDir, originFilePath)
  if (resolvedOriginFilePath) {
    try {
      return await fsp.readFile(resolvedOriginFilePath)
    } catch (_e) {
      // Continue to fetch resources from game server
    }
  }

  if (!serverIp) {
    return undefined
  }

  const resourceUrl = `https://${serverIp}${pathname}`
  try {
    const response = await session.defaultSession.fetch(resourceUrl)
    if (!response.ok) {
      warn('kcs-resource: game server returned', response.status, resourceUrl)
      return undefined
    }
    return Buffer.from(await response.arrayBuffer())
  } catch (e) {
    warn('kcs-resource: failed to fetch', resourceUrl, e)
    return undefined
  }
}

const findHackFilePathAsync = async (
  cacheDir: string,
  pathname: string,
  overrideOnly = false,
): Promise<string | undefined> => {
  const kanColleRoot = getKanColleRoot(cacheDir)
  if (!kanColleRoot) {
    return undefined
  }
  const candidates = getCacheCandidatePaths(cacheDir, pathname)
  if (candidates.length === 0) {
    return undefined
  }
  let realKanColleRoot: string
  try {
    realKanColleRoot = await fsp.realpath(kanColleRoot)
  } catch (_e) {
    return undefined
  }
  const targetCandidates = overrideOnly ? [candidates[0]] : candidates
  for (const candidate of targetCandidates) {
    const realCandidate = await resolveContainedRealpathAsync(cacheDir, candidate, realKanColleRoot)
    if (!realCandidate) {
      continue
    }
    try {
      await fsp.access(realCandidate, constants.R_OK)
      return realCandidate
    } catch (_e) {
      // try next candidate
    }
  }
  return undefined
}

export const readKcsResourceOverride = async (pathname: string): Promise<Buffer | undefined> => {
  if (!isStaticResource(pathname)) {
    return undefined
  }

  const cacheDir = getCacheDir()
  const overrideFilePath = await findHackFilePathAsync(cacheDir, pathname, true)
  if (!overrideFilePath) {
    return undefined
  }

  const resolvedOverrideFilePath = await resolveContainedRealpathAsync(cacheDir, overrideFilePath)
  if (!resolvedOverrideFilePath) {
    return undefined
  }

  try {
    return await fsp.readFile(resolvedOverrideFilePath)
  } catch (_e) {
    return undefined
  }
}

// Must run before app `ready`.
export const registerKcsResourceScheme = () => {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: SCHEME,
      privileges: {
        standard: true,
        secure: true,
        supportFetchAPI: true,
        corsEnabled: true,
        bypassCSP: true,
        stream: true,
      },
    },
  ])
}

// Must run after app `ready`.
export const registerKcsResourceProtocol = () => {
  const ses = session.defaultSession

  // Redirect game static-resource requests to the poi-cache scheme when a local hacked or
  // cached file exists; otherwise let them hit the network untouched.
  ses.webRequest.onBeforeRequest(
    { urls: ['*://*/kcs/*', '*://*/kcs2/*', '*://*/gadget_html5/*'] },
    async (details, callback) => {
      try {
        if (!HACKABLE_RESOURCE_TYPES.has(details.resourceType)) {
          callback({})
          return
        }
        const { pathname } = new URL(details.url)
        const decodedPathname = decodeURIComponent(pathname)
        if (!isStaticResource(decodedPathname)) {
          callback({})
          return
        }
        const overrideOnly = OVERRIDE_ONLY_RESOURCE_TYPES.has(details.resourceType)
        const filePath = await findHackFilePathAsync(getCacheDir(), decodedPathname, overrideOnly)
        if (filePath) {
          callback({ redirectURL: `${SCHEME}://resource${pathname}` })
        } else {
          callback({})
        }
      } catch (_e) {
        callback({})
      }
    },
  )

  // Serve the resolved local file. Resolution is re-done from the request pathname (never a
  // page-supplied file path) and clamped to the KanColle cache root (including canonical
  // symlink targets), returning a uniform 404 for missing or out-of-bounds paths.
  ses.protocol.handle(SCHEME, async (request) => {
    try {
      const { pathname } = new URL(request.url)
      let decodedPathname: string
      try {
        decodedPathname = decodeURIComponent(pathname)
      } catch (_e) {
        return new Response(null, { status: 404 })
      }
      if (!isStaticResource(decodedPathname)) {
        return new Response(null, { status: 404 })
      }
      const cacheDir = getCacheDir()
      const filePath = await findHackFilePathAsync(cacheDir, decodedPathname)
      if (!filePath) {
        return new Response(null, { status: 404 })
      }
      const resolved = await resolveContainedRealpathAsync(cacheDir, filePath)
      if (!resolved) {
        return new Response(null, { status: 404 })
      }
      const fileResponse = await net.fetch(pathToFileURL(resolved).href)
      const headers = new Headers(fileResponse.headers)
      headers.set('Access-Control-Allow-Origin', '*')
      const contentType = (await getMime()).getType(resolved)
      if (contentType) {
        headers.set('Content-Type', contentType)
      }
      return new Response(fileResponse.body, {
        status: fileResponse.status,
        statusText: fileResponse.statusText,
        headers,
      })
    } catch (e) {
      warn('kcs-resource: failed to serve', request.url, e)
      return new Response(null, { status: 500 })
    }
  })
}
