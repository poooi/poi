// Synchronous replacement for @babel/register.
//
// @babel/register@8 compiles in a Node worker thread, but Electron renderer
// processes cannot create Node workers ("The V8 platform used by this instance
// of Node does not support creating Workers"), and poi installs the require
// hook in renderers too. This hook does the same job in-process: pirates +
// @babel/core transformSync, with source-map-support wired up for readable
// stack traces.
//
// Babel and source-map-support load only when a file actually needs compiling.
// External plugin files (outside the app root) are cached under
// APPDATA_PATH/babel-cache; a warm launch returns the compiled source without
// loading Babel. The cache is keyed by the file identity, the Babel config and
// the installed build identity (package-lock in source trees, package.json in
// release ASARs). There is one atomically replaced record per source path, so
// stale entries do not accumulate.
//
// Accepts the options object from babel-register.config.js.
const crypto = require('crypto')
const fs = require('fs')
const path = require('path')
const { addHook } = require('pirates')

const CACHE_FORMAT = 2
const sourceMaps = new Map()
const stats = { hits: 0, misses: 0 }

let installed = false
let options = null
let root = null
let cacheDirectory = null
let configFingerprint
let compiledRoot

const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex')

const isExternal = (filename) => {
  const relative = path.relative(root, filename)
  return relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)
}

const isCompiled = () => {
  if (compiledRoot == null) compiledRoot = fs.existsSync(path.join(root, 'views', 'env.js'))
  return compiledRoot
}

const retainSourceMaps = () => {
  const debug =
    (typeof global.dbg?.isEnabled === 'function' && global.dbg.isEnabled()) ||
    (typeof window !== 'undefined' &&
      typeof window.dbg?.isEnabled === 'function' &&
      window.dbg.isEnabled())
  return Boolean(debug || !isCompiled())
}

const installSourceMapSupport = () => {
  require('@cspotcode/source-map-support').install({
    handleUncaughtExceptions: false,
    environment: 'node',
    retrieveSourceMap: (source) =>
      sourceMaps.has(source) ? { url: null, map: sourceMaps.get(source) } : null,
  })
}

let sourceMapSupportInstalled = false
const retainSourceMap = (filename, map) => {
  if (!map) return
  if (!sourceMapSupportInstalled) {
    installSourceMapSupport()
    sourceMapSupportInstalled = true
  }
  sourceMaps.set(filename, map)
}

const fingerprint = () => {
  if (configFingerprint !== undefined) return configFingerprint
  const hash = crypto.createHash('sha256')
  const inputs = [
    options.configFile,
    path.join(root, 'babel-register.config.js'),
    path.join(root, 'package.json'),
  ]
  // Release ASARs are built from git without package-lock.json; their
  // package.json version/latestCommit is the installed build identity. Source
  // and worktree builds also include the lockfile so dependency changes
  // invalidate transformed plugin output.
  const lockfile = path.join(root, 'package-lock.json')
  if (fs.existsSync(lockfile)) inputs.push(lockfile)
  for (const file of inputs) {
    let content
    try {
      content = fs.readFileSync(file)
    } catch (_error) {
      configFingerprint = null
      return configFingerprint
    }
    hash.update(content)
    hash.update('\0')
  }
  hash.update(String(CACHE_FORMAT))
  configFingerprint = hash.digest('hex')
  return configFingerprint
}

const cacheKey = (code, filename) => {
  const config = fingerprint()
  if (!config) return null
  let fileStat
  try {
    fileStat = fs.statSync(filename)
  } catch (_error) {
    return null
  }
  return sha256(
    [config, filename, fileStat.mtimeMs, fileStat.size, sha256(code).slice(0, 16)].join('\0'),
  )
}

const cacheFile = (filename) => path.join(cacheDirectory, `${sha256(filename)}.json`)

const readCache = (file, key, needsMap) => {
  try {
    const entry = JSON.parse(fs.readFileSync(file, 'utf8'))
    if (entry?.format !== CACHE_FORMAT || entry.key !== key || typeof entry.code !== 'string') {
      return null
    }
    return needsMap && !entry.map ? null : entry
  } catch (_error) {
    return null
  }
}

const writeCache = (file, key, code, map) => {
  let temporary
  try {
    fs.mkdirSync(cacheDirectory, { recursive: true })
    temporary = `${file}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`
    fs.writeFileSync(
      temporary,
      JSON.stringify({ format: CACHE_FORMAT, key, code, map: map ?? null }),
    )
    // Rename is atomic on the same filesystem: an interrupted write leaves a
    // .tmp file behind, never a half-written record that a later launch reads.
    fs.renameSync(temporary, file)
  } catch (_error) {
    if (temporary) {
      try {
        fs.rmSync(temporary, { force: true })
      } catch (_cleanupError) {
        // Keep the transform result even if the best-effort cleanup fails.
      }
    }
  }
}

const compile = (code, filename, needsMap) => {
  const { transformSync } = require('@babel/core')
  return transformSync(code, {
    filename,
    configFile: options.configFile,
    babelrc: options.babelrc,
    // Keep the map separate from the returned code: source-map-support reads
    // result.map, so an embedded inline map would only duplicate it.
    sourceMaps: needsMap ? true : false,
    caller: {
      name: 'poi-babel-hook',
      // poi keeps import() native so ESM-only packages stay loadable
      // (see the transform-dynamic-import handling in babel.config.js).
      supportsDynamicImport: true,
      supportsStaticESM: false,
      supportsExportNamespaceFrom: false,
      supportsTopLevelAwait: false,
    },
  })
}

const transform = (code, filename) => {
  const external = isExternal(filename)
  const needsMap = retainSourceMaps()
  let key = null

  if (external && cacheDirectory) {
    key = cacheKey(code, filename)
    if (key) {
      const file = cacheFile(filename)
      const cached = readCache(file, key, needsMap)
      if (cached) {
        stats.hits += 1
        if (needsMap) retainSourceMap(filename, cached.map)
        return cached.code
      }
      stats.misses += 1
    }
  }

  const result = compile(code, filename, needsMap)
  if (!result) return code
  if (needsMap) retainSourceMap(filename, result.map)
  if (external && key) writeCache(cacheFile(filename), key, result.code, result.map)
  return result.code
}

const install = (nextOptions) => {
  if (nextOptions?.cacheDir) cacheDirectory = path.resolve(nextOptions.cacheDir)
  if (installed) return
  options = nextOptions
  if (!options?.configFile) throw new Error('babel-hook requires a configFile option')
  installed = true
  root = path.resolve(path.dirname(options.configFile))

  addHook(transform, {
    exts: options.extensions,
    // Third-party plugins live in a node_modules directory outside poi's
    // root (ignore: [] in the old @babel/register options), so node_modules
    // must not be excluded here.
    ignoreNodeModules: false,
    matcher: (filename) => options.only.some((re) => re.test(filename)),
  })
}

install.getStats = () => ({ hits: stats.hits, misses: stats.misses })

module.exports = install
