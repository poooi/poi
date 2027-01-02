// Shared cache-path logic for the KanColle static-resource hack. Plain CommonJS with no
// Electron deps so it can be required from both the main process (lib/kcs-resource.ts) and
// the webview preload's isolated world (resource-hack.js).
const fs = require('fs')
const path = require('path-extra')

const STATIC_RESOURCE_PATH_LIST = ['/kcs/', '/kcs2/', '/gadget_html5/']

const normalizeStaticResourcePathname = (pathname = '') => {
  if (typeof pathname !== 'string' || pathname.length === 0) {
    return undefined
  }
  if (pathname.includes('\0') || pathname.includes('\\')) {
    return undefined
  }
  if (!pathname.startsWith('/') || pathname.endsWith('/')) {
    return undefined
  }
  const segments = pathname.split('/')
  if (segments.some((segment) => segment === '.' || segment === '..')) {
    return undefined
  }
  const normalized = path.posix.normalize(pathname)
  if (normalized !== pathname) {
    return undefined
  }
  if (
    !STATIC_RESOURCE_PATH_LIST.some(
      (basePath) => normalized.startsWith(basePath) && normalized.length > basePath.length,
    )
  ) {
    return undefined
  }
  return normalized
}

const getKanColleRoot = (cacheDir) => {
  if (typeof cacheDir !== 'string' || cacheDir.length === 0) {
    return undefined
  }
  return path.resolve(cacheDir, 'KanColle')
}

const isPathWithinRoot = (targetPath, rootPath) => {
  if (typeof targetPath !== 'string' || typeof rootPath !== 'string') {
    return false
  }
  const resolvedRoot = path.resolve(rootPath)
  const resolvedTarget = path.resolve(targetPath)
  const rootPrefix = resolvedRoot.endsWith(path.sep) ? resolvedRoot : resolvedRoot + path.sep
  return resolvedTarget.startsWith(rootPrefix)
}

const isStaticResource = (pathname = '') => Boolean(normalizeStaticResourcePathname(pathname))

// Candidate on-disk paths for a `/kcs*` pathname under the cache dir: the `.hack.<ext>`
// override variant (preferred) and the plain cached origin file.
const getCacheCandidatePaths = (cacheDir, pathname = '') => {
  const kanColleRoot = getKanColleRoot(cacheDir)
  const normalizedPathname = normalizeStaticResourcePathname(pathname)
  if (!kanColleRoot || !normalizedPathname) {
    return []
  }

  const parsed = path.posix.parse(normalizedPathname)
  const hackedRelative = path.posix.join(parsed.dir, `${parsed.name}.hack${parsed.ext}`)

  const hackedFilePath = path.resolve(kanColleRoot, hackedRelative.slice(1))
  const originFilePath = path.resolve(kanColleRoot, normalizedPathname.slice(1))
  if (
    !isPathWithinRoot(hackedFilePath, kanColleRoot) ||
    !isPathWithinRoot(originFilePath, kanColleRoot)
  ) {
    return []
  }
  return [hackedFilePath, originFilePath]
}

// Synchronous resolve (used off the hot path, e.g. login-script reinjection).
const findHackFilePath = (cacheDir, pathname = '') => {
  const kanColleRoot = getKanColleRoot(cacheDir)
  if (!kanColleRoot) {
    return undefined
  }
  const candidates = getCacheCandidatePaths(cacheDir, pathname)
  if (candidates.length === 0) {
    return undefined
  }
  let realKanColleRoot
  try {
    realKanColleRoot = fs.realpathSync(kanColleRoot)
  } catch (_e) {
    return undefined
  }
  for (const candidate of candidates) {
    try {
      const realCandidate = fs.realpathSync(candidate)
      if (!isPathWithinRoot(realCandidate, realKanColleRoot)) {
        continue
      }
      fs.accessSync(realCandidate, fs.constants.R_OK)
      return realCandidate
    } catch (_e) {
      // try next candidate
    }
  }
  return undefined
}

module.exports = {
  STATIC_RESOURCE_PATH_LIST,
  normalizeStaticResourcePathname,
  getKanColleRoot,
  isPathWithinRoot,
  isStaticResource,
  getCacheCandidatePaths,
  findHackFilePath,
}
