'use strict'

// Blueprint's CommonJS entry eagerly loads every icon component and both SVG
// path indexes. Seed the host package's three aggregate indexes as lazy modules
// in require.cache before @blueprintjs/core loads. The lazy getters reuse the
// upstream leaf files, so <Icon> keeps its split-by-size loader and icon-font
// fallback. Seeding by resolved absolute path leaves standalone plugins' own
// Blueprint copies and the global Module._load untouched.

const Module = require('module')
const path = require('path')

const INDEXES = {
  generated: '@blueprintjs/icons/lib/cjs/generated/index',
  paths16: '@blueprintjs/icons/lib/cjs/generated/16px/paths',
  paths20: '@blueprintjs/icons/lib/cjs/generated/20px/paths',
}

function cacheModule(filename, exports) {
  const cached = new Module(filename, module)
  cached.filename = filename
  cached.paths = Module._nodeModulePaths(path.dirname(filename))
  cached.exports = exports
  cached.loaded = true
  return cached
}

function defineLazyValue(target, name, load) {
  let loaded = false
  let value
  Object.defineProperty(target, name, {
    configurable: true,
    enumerable: true,
    get() {
      if (!loaded) {
        value = load()
        loaded = true
      }
      return value
    },
  })
}

function createPathsIndex(filename) {
  const iconRequire = Module.createRequire(filename)
  // Both path indexes share the 16px name table; only their leaf paths differ.
  const { BlueprintIcons_16: icons } = iconRequire('../../16px/blueprint-icons-16')
  const lazy = {}
  Object.defineProperty(lazy, '__esModule', { value: true })

  for (const [name, kebabName] of Object.entries(icons)) {
    defineLazyValue(lazy, name, () => iconRequire(`./${kebabName}`).default)
  }
  return lazy
}

function createGeneratedIndex(filename) {
  const iconRequire = Module.createRequire(filename)
  const upstream = iconRequire('../index')
  const { BlueprintIcons_16: icons } = iconRequire('./16px/blueprint-icons-16')
  const lazy = {}
  Object.defineProperties(lazy, Object.getOwnPropertyDescriptors(upstream))

  for (const [name, kebabName] of Object.entries(icons)) {
    if (Object.prototype.hasOwnProperty.call(lazy, name)) continue
    defineLazyValue(lazy, name, () => iconRequire(`./components/${kebabName}`)[name])
  }
  return lazy
}

let filenames
try {
  filenames = {
    generated: require.resolve(INDEXES.generated),
    paths16: require.resolve(INDEXES.paths16),
    paths20: require.resolve(INDEXES.paths20),
  }
} catch {
  // If a Blueprint upgrade changes the internal layout, leave the upstream
  // eager modules in place instead of failing the renderer.
}

if (filenames) {
  const seeded = []
  try {
    if (!Module._cache[filenames.paths16]) {
      Module._cache[filenames.paths16] = cacheModule(
        filenames.paths16,
        createPathsIndex(filenames.paths16),
      )
      seeded.push(filenames.paths16)
    }
    if (!Module._cache[filenames.paths20]) {
      Module._cache[filenames.paths20] = cacheModule(
        filenames.paths20,
        createPathsIndex(filenames.paths20),
      )
      seeded.push(filenames.paths20)
    }
    if (!Module._cache[filenames.generated]) {
      Module._cache[filenames.generated] = cacheModule(
        filenames.generated,
        createGeneratedIndex(filenames.generated),
      )
      seeded.push(filenames.generated)
    }
  } catch {
    // Roll back only the indexes seeded here; already loaded modules stay intact.
    for (const filename of seeded) delete Module._cache[filename]
  }
}
