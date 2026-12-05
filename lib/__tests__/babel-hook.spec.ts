import { spawnSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  statSync,
  truncateSync,
  writeFileSync,
} from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

vi.setConfig({ testTimeout: 30_000 })

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const hostModule = path.join(repoRoot, 'lib', 'module-path.ts')

let workRoot = ''

interface RunOptions {
  cache: string
  host?: string
  mode?: string
  plugin: string
  root?: string
}

interface RunResult {
  afterHost: boolean | null
  afterPlugin: boolean
  before: boolean
  hostLoaded: boolean | null
  stack: string | null
  stats: { hits: number; misses: number }
  value: unknown
}

const runner = `
const path = require('path')
const [hookRoot, appRoot, plugin, cache, host, mode] = process.argv.slice(2)
const hook = require(path.join(hookRoot, 'babel-hook'))
hook({ ...require(path.join(appRoot, 'babel-register.config')), cacheDir: cache })
const hasBabel = () => Object.keys(require.cache).some((item) => item.split('\\\\').join('/').includes('/@babel/core/'))
const before = hasBabel()
const hostLoaded = host ? Boolean(require(host)) : null
const afterHost = host ? hasBabel() : null
const loaded = require(plugin)
const afterPlugin = hasBabel()
let value = null
let stack = null
if (mode === 'throw') {
  try { loaded() } catch (error) { stack = error.stack }
} else {
  value = typeof loaded === 'function' ? loaded('x') : loaded
}
process.stdout.write(JSON.stringify({ before, afterHost, afterPlugin, hostLoaded, value, stack, stats: hook.getStats() }))
`

const createCase = (name: string) => {
  const root = path.join(workRoot, name)
  const cache = path.join(root, 'cache')
  const plugins = path.join(root, 'plugins')
  mkdirSync(cache, { recursive: true })
  mkdirSync(plugins, { recursive: true })
  return { cache, plugins }
}

const writePlugin = (dir: string, filename: string, source: string): string => {
  const file = path.join(dir, filename)
  writeFileSync(file, source)
  return file
}

const cacheEntries = (cache: string): string[] =>
  readdirSync(cache).filter(
    (name) => name.endsWith('.json') && statSync(path.join(cache, name)).isFile(),
  )

const run = ({ plugin, cache, host = '', mode = '', root = repoRoot }: RunOptions): RunResult => {
  const result = spawnSync(
    process.execPath,
    [path.join(workRoot, 'runner.cjs'), repoRoot, root, plugin, cache, host, mode],
    { encoding: 'utf8', env: { ...process.env, NODE_ENV: 'test' }, timeout: 30_000 },
  )
  if (result.status !== 0) {
    throw new Error(`hook subprocess failed (${result.status}): ${result.stderr}`)
  }
  const parsed: RunResult = JSON.parse(result.stdout)
  return parsed
}

describe('babel-hook lazy compiler and external plugin cache', () => {
  beforeAll(() => {
    workRoot = mkdtempSync(path.join(os.tmpdir(), 'poi-babel-hook-'))
    writeFileSync(path.join(workRoot, 'runner.cjs'), runner)
  })

  afterAll(() => {
    rmSync(workRoot, { recursive: true, force: true })
  })

  it('loads Babel only when transforming and hits the plugin cache on a warm launch', () => {
    const { cache, plugins } = createCase('warm')
    const plugin = writePlugin(
      plugins,
      'legacy.es',
      `const marker = 'v1'\nexport default function legacy(value) {\n  return value + ':' + marker\n}\n`,
    )

    const cold = run({ plugin, cache, host: hostModule })
    expect(cold).toMatchObject({
      before: false,
      afterHost: true,
      afterPlugin: true,
      hostLoaded: true,
      value: 'x:v1',
      stats: { hits: 0, misses: 1 },
    })
    // The in-repo host module was compiled but never cached; only the external
    // plugin has a persistent record.
    expect(cacheEntries(cache)).toHaveLength(1)

    const warm = run({ plugin, cache })
    expect(warm).toMatchObject({
      before: false,
      afterPlugin: false,
      value: 'x:v1',
      stats: { hits: 1, misses: 0 },
    })
  })

  it('does not load Babel for a JavaScript-only plugin', () => {
    const { cache, plugins } = createCase('javascript')
    const plugin = writePlugin(plugins, 'index.js', `module.exports = { marker: 'plain-js' }\n`)

    const result = run({ plugin, cache })
    expect(result).toMatchObject({
      before: false,
      afterPlugin: false,
      value: { marker: 'plain-js' },
      stats: { hits: 0, misses: 0 },
    })
    expect(cacheEntries(cache)).toHaveLength(0)
  })

  it('invalidates the record when the plugin source changes and replaces it in place', () => {
    const { cache, plugins } = createCase('invalidate')
    const plugin = writePlugin(
      plugins,
      'legacy.es',
      `const marker = 'v1'\nexport default function legacy(value) {\n  return value + ':' + marker\n}\n`,
    )

    expect(run({ plugin, cache }).value).toBe('x:v1')
    writePlugin(
      plugins,
      'legacy.es',
      `const marker = 'v2'\nexport default function legacy(value) {\n  return value + ':' + marker\n}\n`,
    )

    const changed = run({ plugin, cache })
    expect(changed).toMatchObject({ value: 'x:v2', stats: { hits: 0, misses: 1 } })
    // One record per source path: the stale record is replaced, not accumulated.
    expect(cacheEntries(cache)).toHaveLength(1)
  })

  it('keeps warm caching in a release layout without package-lock.json', () => {
    const releaseRoot = path.join(workRoot, 'release-app')
    const pluginRoot = path.join(workRoot, 'release-plugin')
    const cache = path.join(workRoot, 'release-cache')
    mkdirSync(releaseRoot, { recursive: true })
    mkdirSync(pluginRoot, { recursive: true })
    mkdirSync(cache, { recursive: true })
    writeFileSync(
      path.join(releaseRoot, 'babel.config.js'),
      `module.exports = require(${JSON.stringify(path.join(repoRoot, 'babel.config.js'))})\n`,
    )
    writeFileSync(
      path.join(releaseRoot, 'babel-register.config.js'),
      `module.exports = {
  configFile: require.resolve('./babel.config.js'),
  babelrc: false,
  only: [/\\.(es|ts|tsx)$/],
  ignore: [],
  extensions: ['.es', '.ts', '.tsx'],
  cache: false,
}
`,
    )
    const writeManifest = (latestCommit: string) =>
      writeFileSync(
        path.join(releaseRoot, 'package.json'),
        `${JSON.stringify({ name: 'poi', version: '12.0.1', latestCommit }, null, 2)}\n`,
      )
    writeManifest('release-commit-1')
    expect(existsSync(path.join(releaseRoot, 'package-lock.json'))).toBe(false)
    const plugin = writePlugin(
      pluginRoot,
      'legacy.es',
      `export default function legacy(value) {\n  return value + ':release'\n}\n`,
    )

    expect(run({ root: releaseRoot, plugin, cache })).toMatchObject({
      value: 'x:release',
      stats: { hits: 0, misses: 1 },
    })
    expect(run({ root: releaseRoot, plugin, cache }).stats).toEqual({ hits: 1, misses: 0 })

    writeManifest('release-commit-2')
    expect(run({ root: releaseRoot, plugin, cache }).stats).toEqual({ hits: 0, misses: 1 })
    expect(cacheEntries(cache)).toHaveLength(1)
  })

  it('recovers from an interrupted cache record', () => {
    const { cache, plugins } = createCase('interrupted')
    const plugin = writePlugin(
      plugins,
      'legacy.es',
      `export default function legacy(value) {\n  return value + ':interrupted'\n}\n`,
    )

    expect(run({ plugin, cache }).value).toBe('x:interrupted')
    const [entry] = cacheEntries(cache)
    truncateSync(path.join(cache, entry), 12)

    const recovered = run({ plugin, cache })
    expect(recovered).toMatchObject({
      value: 'x:interrupted',
      stats: { hits: 0, misses: 1 },
    })
    expect(cacheEntries(cache)).toHaveLength(1)
    expect(run({ plugin, cache }).stats).toEqual({ hits: 1, misses: 0 })
  })

  it('keeps working when the cache record is unreadable', () => {
    const { cache, plugins } = createCase('unreadable')
    const plugin = writePlugin(
      plugins,
      'legacy.es',
      `export default function legacy(value) {\n  return value + ':unreadable'\n}\n`,
    )

    expect(run({ plugin, cache }).value).toBe('x:unreadable')
    const [entry] = cacheEntries(cache)
    rmSync(path.join(cache, entry))
    mkdirSync(path.join(cache, entry))

    const result = run({ plugin, cache })
    expect(result).toMatchObject({
      value: 'x:unreadable',
      stats: { hits: 0, misses: 1 },
    })
  })

  it('retains source diagnostics for a cache hit', () => {
    const { cache, plugins } = createCase('source-map')
    const plugin = writePlugin(
      plugins,
      'boom.es',
      `export default function boom() {\n  throw new Error('boom')\n}\n`,
    )

    expect(run({ plugin, cache, mode: 'throw' }).stats).toEqual({ hits: 0, misses: 1 })
    const warm = run({ plugin, cache, mode: 'throw' })
    expect(warm.stats).toEqual({ hits: 1, misses: 0 })
    expect(warm.stack).toContain('boom.es:2')
  })
})
