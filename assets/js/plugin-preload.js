const remote = require('@electron/remote')
const { join } = require('path')
const ROOT = remote.getGlobal('ROOT')
const MODULE_PATH = remote.getGlobal('MODULE_PATH')
const APPDATA_PATH = remote.getGlobal('APPDATA_PATH')
const config = remote.require('./lib/config')
// Keep the lightweight pirates hook for legacy plugin pages, but defer Babel
// Core and source-map-support until this window actually transforms a file.
require(`${ROOT}/babel-hook`)({
  ...require(`${ROOT}/babel-register.config`),
  cacheDir: join(APPDATA_PATH, 'babel-cache'),
})
const { setAllowedPath } = require(`${ROOT}/lib/module-path`)

setAllowedPath(MODULE_PATH, ROOT)

const onZoomChange = (value) => {
  remote.getCurrentWebContents().zoomFactor = value
}

const handleZoom = (path, value) => {
  if (path === 'poi.appearance.zoom') {
    onZoomChange(value)
  }
}

config.addListener('config.set', handleZoom)

window.addEventListener('unload', (e) => {
  config.removeListener('config.set', handleZoom)
})

document.addEventListener('DOMContentLoaded', () =>
  onZoomChange(config.get('poi.appearance.zoom', 1)),
)
