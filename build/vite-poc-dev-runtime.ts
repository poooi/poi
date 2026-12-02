import type * as PoiStore from '../views/create-store'
// Keep env setup ahead of React imports, as index.html does in the production app.
import type * as PoiEnv from '../views/env'
import type * as PoiI18next from '../views/env-parts/i18next'

declare global {
  interface Window {
    __poiViteEnv: typeof PoiEnv
    __poiViteStore: typeof PoiStore
    __poiViteI18next: typeof PoiI18next
  }
}

const path = require('node:path')
const root = process.cwd()
require(path.join(root, 'babel-hook.js'))(require(path.join(root, 'babel-register.config.js')))
window.__poiInitPluginHost = () => require(path.join(root, 'build/vite-plugin-host.cjs'))
window.__poiViteEnv = require(path.join(root, 'views/env.ts'))
window.__poiViteStore = require(path.join(root, 'views/create-store.ts'))
window.__poiViteI18next = require(path.join(root, 'views/env-parts/i18next.ts'))
await import('../views/app')
await import('../views/services')

export {}
