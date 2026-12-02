const remote = require('@electron/remote')
// Loaded from the built app root before third-party renderer modules execute.
const { realpathSync } = require('node:fs')
const { registerHooks } = require('node:module')
const path = require('node:path')
const { pathToFileURL } = require('node:url')

const shared = new Set([
  'react',
  'react-dom',
  'react-redux',
  'redux',
  '@reduxjs/toolkit',
  'reselect',
  'styled-components',
  '@blueprintjs/core',
  '@blueprintjs/icons',
  'react-i18next',
  'i18next',
  'lodash',
  'classnames',
  'prop-types',
  'react-fontawesome',
])
// Node supplies canonical parent URLs, including macOS's /private prefix.
const data = realpathSync(remote.getGlobal('APPDATA_PATH'))
const hostRoot = remote.getGlobal('ROOT')
const pluginURL = pathToFileURL(path.join(data, 'plugins') + path.sep).href
const extraURL = pathToFileURL(path.join(data, 'plugins-extra') + path.sep).href

function isShared(id) {
  if (shared.has(id) || id.startsWith('@fortawesome/')) return true
  const scopeEnd = id.startsWith('@') ? id.indexOf('/') + 1 : 0
  const subpath = id.indexOf('/', scopeEnd)
  return subpath !== -1 && shared.has(id.slice(0, subpath))
}

registerHooks({
  resolve(id, context, nextResolve) {
    const parent = context.parentURL
    const hostView = id.startsWith('views/')
    if (
      (hostView || isShared(id)) &&
      (parent?.startsWith(pluginURL) || parent?.startsWith(extraURL))
    ) {
      const target = hostView ? path.join(hostRoot, id) : id
      return { url: pathToFileURL(require.resolve(target)).href, shortCircuit: true }
    }
    return nextResolve(id, context)
  },
})
