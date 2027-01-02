// The renderer entry installs the source hook when it is actually needed; the
// plugin lifecycle installs it before loading an external plugin. Compiled
// host renders and standalone preloads therefore never load Babel themselves.

// Must run before the first @blueprintjs/core or @blueprintjs/icons import.
require('../lib/lazy-blueprint-icons')
// Patches plugin-only dependencies when they are first required instead of
// loading react-bootstrap and friends on every startup.
require('./polyfills/module-patches').installPluginModulePatches()

import type * as WebContentUtils from 'lib/webcontent-utils'

import * as remote from '@electron/remote'
import fs from 'fs-extra'
import lodash from 'lodash'
import { join } from 'path'

import type * as sentryType from '../lib/sentry'

import { setAllowedPath } from '../lib/module-path'
import { config } from './env-parts/config'
import { subscribeConfigSet } from './env-parts/config-events'
import {
  APPDATA_PATH,
  isDevVersion,
  isMain,
  isSafeMode,
  LATEST_COMMIT,
  MODULE_PATH,
  PLUGIN_EXTRA_PATH,
  PLUGIN_PATH,
  ROOT,
} from './env-parts/const'
import { dbg } from './env-parts/dbg'
import { remoteSnapshot } from './env-parts/remote-snapshot'

if (
  process.env.NODE_ENV === 'production' &&
  !dbg?.isEnabled?.() &&
  config.get?.('poi.misc.exceptionReporting', true)
) {
  // Keep the Sentry renderer SDK out of startups where reporting is disabled.
  const { init, flushEarlyErrors, updateProxyMode }: typeof sentryType = require('../lib/sentry')
  init({
    build: LATEST_COMMIT,
    paths: [ROOT, APPDATA_PATH],
    config,
    safeMode: Boolean(isSafeMode),
    isDevVersion: Boolean(isDevVersion),
  })
  subscribeConfigSet((configPath, value) => {
    if (configPath === 'proxy.use') {
      updateProxyMode(value)
    }
  })
  flushEarlyErrors(window, config)
} else if (typeof window !== 'undefined' && window.__poiEarlyErrors) {
  window.__poiEarlyErrors.length = 0
  window.__poiEarlyErrors = undefined
}

// Add ROOT to `require` search path
setAllowedPath(MODULE_PATH, ROOT)

// Re-exports
export {
  config,
  type ConfigInstance,
  type Config,
  type ConfigValue,
  type ConfigPath,
} from './env-parts/config'
export * from './env-parts/const'
export * from './env-parts/ipc'
export * from './env-parts/dbg'

// Fallback support of remote module
if (!require('electron').remote) {
  require('electron').remote = remote
}

if (isMain) {
  fs.ensureDirSync(PLUGIN_PATH)
  fs.ensureDirSync(join(PLUGIN_PATH, 'node_modules'))
  fs.ensureDirSync(PLUGIN_EXTRA_PATH)
  fs.ensureDirSync(join(PLUGIN_EXTRA_PATH, 'node_modules'))

  const { stopNavigateAndHandleNewWindow, handleWebviewPreloadHack }: typeof WebContentUtils =
    remote.require('./lib/webcontent-utils')
  stopNavigateAndHandleNewWindow(remote.getCurrentWebContents().id)
  handleWebviewPreloadHack(remote.getCurrentWebContents().id)
}

require('./env-parts/dbg')

// Disable eval
window.eval = global.eval = function () {
  throw new Error('Sorry, this app does not support window.eval().')
}

// Shortcuts and Components
window._ = lodash // TODO: Backward compatibility
window.$ = (param: string) => document.querySelector(param)
window.$$ = (param: string) => document.querySelectorAll(param)

// Polyfills
Object.clone = (obj) => lodash.cloneDeep(obj)
Object.remoteClone = remoteSnapshot

// Node modules
require('./env-parts/config')

// Fix Blueprint components mounted in a non-laid-out subtree (also covers plugins)
require('./polyfills/blueprint-measurement')

// Polyfill for old plugins
require('./polyfills/react-fontawesome')

// i18n config
require('./env-parts/i18next')

// window.notify
require('./env-parts/notif-center')
require('./env-parts/modal')

// Custom theme
require('./env-parts/theme')

// Global data resolver
require('./env-parts/data-resolver')

// Getter
require('./env-parts/getter')

// Only used by main window
if (isMain) {
  require('./env-parts/devtool-message')
}
