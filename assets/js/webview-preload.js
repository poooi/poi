// Game webview preload. Runs with `contextIsolation: true`, so this file executes in the
// isolated world (it keeps Node / `@electron/remote` access), while the page-facing hacks
// are pushed into the page's main world via `contextBridge.executeInMainWorld`. The two
// worlds communicate through the `poiPreloadBridge` exposed below.
const remote = require('@electron/remote')
const { contextBridge, ipcRenderer } = require('electron')

const config = remote.require('./lib/config')

const { installCapturePage } = require('./capture-page')
// Requiring cookie-hack also installs the isolated-world cookie/UA/redirect handling.
const { installPageHooks } = require('./cookie-hack')
const { installDisableTab } = require('./disable-tab')
const { installPageAlign } = require('./page-align')
const { createResourceResolver, installResourceHack } = require('./resource-hack')
const { installXhrHack } = require('./xhr-hack')

// Game traffic goes to lib/game-api-broadcaster.ts over fire-and-forget IPC. A synchronous
// `@electron/remote` call here would block the game page on the main process for every XHR.
// Keep the channel names in sync with the broadcaster.
const GAME_API_REQUEST_CHANNEL = 'game-api::request'
const GAME_API_RESPONSE_CHANNEL = 'game-api::response'
const GAME_API_ERROR_CHANNEL = 'game-api::error'

// IPC arguments are structured-cloned; the game only sends string bodies, so drop anything
// else (e.g. FormData) rather than throw.
const toBody = (body) => (typeof body === 'string' ? body : '')

// The bridge is reachable by any script on the (untrusted) game page, so validate inputs
// before handing them to the broadcaster. This bounds the surface to game-shaped traffic;
// it cannot fully prevent a hostile in-page script from forging plausible API events, since
// the legitimate game emits the same calls. Downstream consumers additionally filter to
// `/kcsapi` and require valid JSON.
const ALLOWED_METHODS = new Set(['GET', 'POST', 'PUT', 'DELETE', 'HEAD', 'PATCH', 'OPTIONS'])
const isAllowedMethod = (method) =>
  typeof method === 'string' && ALLOWED_METHODS.has(method.toUpperCase())
// Covers both `/kcsapi/*` and the `/kcs2/js/main.js` game-start marker.
const isGamePath = (pathname) => typeof pathname === 'string' && pathname.startsWith('/kcs')

// Privileged API bridged into the page's main world. All Node / `@electron/remote` access
// stays here in the isolated world; the main-world hacks call back through it.
contextBridge.exposeInMainWorld('poiPreloadBridge', {
  sendRequest: (method, pathname, responseURL, request) => {
    if (!isAllowedMethod(method) || !isGamePath(pathname) || typeof responseURL !== 'string') {
      return
    }
    ipcRenderer.send(GAME_API_REQUEST_CHANNEL, method, pathname, responseURL, toBody(request))
  },
  sendResponse: (method, pathname, responseURL, request, response, responseType, status) => {
    if (!isAllowedMethod(method) || !isGamePath(pathname) || typeof responseURL !== 'string') {
      return
    }
    try {
      ipcRenderer.send(
        GAME_API_RESPONSE_CHANNEL,
        method,
        pathname,
        responseURL,
        toBody(request),
        response,
        responseType,
        status,
      )
    } catch (e) {
      // A `json` response that cannot be structured-cloned; nothing downstream can use it.
      console.warn('[poi] failed to report game response', pathname, e)
    }
  },
  sendError: (pathname, responseURL, status) => {
    if (typeof responseURL !== 'string') {
      return
    }
    ipcRenderer.send(GAME_API_ERROR_CHANNEL, pathname, responseURL, status)
  },
  resolveHackedResource: createResourceResolver(remote),
  isNetworkAlertDisabled: () => config.get('poi.misc.disablenetworkalert', false),
  getHomepageHost: () => {
    try {
      return new URL(config.get('poi.misc.homepage', config.getDefault('poi.misc.homepage'))).host
    } catch (_e) {
      return ''
    }
  },
})

// Install a page-facing hack in the main world. `executeInMainWorld` is experimental, so a
// failure is logged rather than allowed to abort the rest of the preload.
const installInMainWorld = (name, func) => {
  try {
    contextBridge.executeInMainWorld({ func })
  } catch (e) {
    console.error(`[poi] failed to install ${name} in the game page's main world`, e)
  }
}

// The XHR hack is installed first so the game's own requests are intercepted from
// document-start.
installInMainWorld('xhr-hack', installXhrHack)
installInMainWorld('resource-hack', installResourceHack)
installInMainWorld('page-align', installPageAlign)
installInMainWorld('capture-page', installCapturePage)
installInMainWorld('disable-tab', installDisableTab)
installInMainWorld('page-hooks', installPageHooks)
