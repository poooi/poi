import { app, nativeImage, Tray } from 'electron'
import path from 'path'

import windowManager from './window'

declare global {
  var appTray: Tray
}

const getIcon = (platform: NodeJS.Platform) => {
  if (platform === 'linux') {
    return 'poi_32x32.png'
  }
  if (platform === 'darwin') {
    return 'poi_monochrome.png'
  }
  return 'poi.ico'
}

const getIconPath = (platform: NodeJS.Platform) =>
  path.join(global.ROOT, 'assets', 'icons', getIcon(platform))

let tray: Tray | null = null
let waitingForReady = false

const createTray = () => {
  if (tray) {
    return
  }

  const iconPath = getIconPath(process.platform)
  tray = new Tray(iconPath)
  if (process.platform === 'darwin') {
    const icon = nativeImage.createFromPath(iconPath)
    icon.setTemplateImage(true)
    tray.setImage(icon)
  }
  global.appTray = tray
  tray.on('click', () => {
    windowManager.restoreAllWindowsFromTray()
  })
  tray.setToolTip(app.getName())
}

/**
 * Create the tray icon. app.ts calls this before the initial renderer starts
 * loading so the renderer and plugins can capture the appTray global, but the
 * helper also handles an early call so importing it can never miss the ready
 * event.
 */
export const initTray = () => {
  if (tray) {
    return
  }

  if (app.isReady()) {
    createTray()
    return
  }

  if (!waitingForReady) {
    waitingForReady = true
    app.once('ready', () => {
      waitingForReady = false
      createTray()
    })
  }
}
