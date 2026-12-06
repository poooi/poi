import type { ConfigPath, ConfigValue } from 'lib/config'
import type * as WebContentUtils from 'lib/webcontent-utils'
import type { Plugin } from 'views/services/plugin-manager'

import { BlueprintProvider } from '@blueprintjs/core'
import * as remote from '@electron/remote'
import { TitleBar } from 'electron-react-titlebar/renderer'
import { restoreWindowState, watchWindowBounds } from 'lib/window-bounds'
import { join } from 'path'
import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react'
import ReactDOM from 'react-dom'
import { StyleSheetManager, styled } from 'styled-components'
import { appMenu } from 'views/components/etc/menu'
// Must be the shared main-process instance: a bundled `lib/config` copy would be
// a second PoiConfig rewriting the whole config file from a stale snapshot
import { ROOT, config, ipc } from 'views/env'
import { subscribeConfigSet } from 'views/env-parts/config-events'
import { loadStyle } from 'views/env-parts/theme'
import { fileUrl } from 'views/utils/tools'

import { WindowEnv } from '../etc/window-env'
import { PluginWrap } from './plugin-wrapper'

const { BrowserWindow, screen } = remote
const { workArea } = screen.getPrimaryDisplay()

declare global {
  interface Window {
    /** set on detached plugin windows so plugins can detect window mode */
    isWindowMode?: boolean
  }
}

interface WindowRect {
  x?: number
  y?: number
  width: number
  height: number
}

const getPluginWindowRect = (plugin: Plugin): WindowRect => {
  const defaultRect: WindowRect = plugin.windowMode
    ? { width: 800, height: 700 }
    : { width: 600, height: 500 }
  const bounds = config.get(`plugin.${plugin.id}.bounds`) ?? defaultRect
  let { x, y, width, height } = bounds
  if (x == null || y == null) {
    return defaultRect
  }
  const validate = (n: number | undefined, min: number, range: number): boolean =>
    n != null && n >= min && n < min + range
  const withinDisplay = (d: Electron.Display): boolean => {
    const wa = d.workArea
    return validate(x, wa.x, wa.width) && validate(y, wa.y, wa.height)
  }
  if (!screen.getAllDisplays().some(withinDisplay)) {
    x = workArea.x
    y = workArea.y
  }
  width ??= defaultRect.width
  height ??= defaultRect.height
  return { x, y, width, height }
}

const PoiAppTabpane = styled.div`
  flex: 1;
  width: 100%;
  overflow: hidden;
`

const FloatContainer = styled.div`
  position: absolute;
  top: 3px;
  right: 3px;
  z-index: 1000;
`

const stylesheetTagsWithID = [
  'bootstrap',
  'normalize',
  'blueprint',
  'blueprint-icon',
  'fontawesome',
]
  .map((id) => `<link rel="stylesheet" type="text/css" id="${id}-css">`)
  .join('')

const stylesheetTagsWithHref = [
  'assets/css/app.css',
  'assets/css/global.css',
  'electron-react-titlebar/assets/style.css',
  'react-resizable/css/styles.css',
  'react-grid-layout/css/styles.css',
]
  .map((href) => `<link rel="stylesheet" type="text/css" href="${fileUrl(require.resolve(href))}">`)
  .join('')

interface Props {
  plugin: Plugin
  closeWindowPortal: () => void
  titleExtra?: React.ReactNode
  pinned: boolean
}

export interface PluginWindowWrapHandle {
  focusWindow: () => void
}

export const PluginWindowWrap = forwardRef<PluginWindowWrapHandle, Props>(
  ({ plugin, closeWindowPortal, titleExtra, pinned }, ref) => {
    const containerElRef = useRef<HTMLDivElement | null>(null)
    if (!containerElRef.current) {
      const el = document.createElement('div')
      el.id = 'plugin-mountpoint'
      Object.assign(el.style, { display: 'flex', flexDirection: 'column', height: '100vh' })
      containerElRef.current = el
    }
    const containerEl = containerElRef.current

    const externalWindowRef = useRef<Window | null>(null)
    const currentWindowRef = useRef<Electron.BrowserWindow | undefined>(undefined)
    const unwatchBoundsRef = useRef<(() => void) | undefined>(undefined)
    const pluginContainer = useRef<HTMLDivElement>(null)

    const [loaded, setLoaded] = useState(false)
    const [windowId, setWindowId] = useState<number | undefined>()
    const [isDarkTheme, setIsDarkTheme] = useState(
      () => config.get('poi.appearance.theme', 'dark') !== 'light',
    )

    const checkBrowserWindowExistence = useCallback((): boolean => {
      if (!windowId || !BrowserWindow.fromId(windowId) || !currentWindowRef.current) {
        console.warn('Plugin window not exists. Removing window...')
        try {
          closeWindowPortal()
        } catch (e) {
          console.error(e)
        }
        return false
      }
      return true
    }, [windowId, closeWindowPortal])

    useImperativeHandle(
      ref,
      () => ({
        focusWindow: () => {
          if (checkBrowserWindowExistence()) {
            if (currentWindowRef.current!.isMinimized()) {
              currentWindowRef.current!.restore()
            }
            currentWindowRef.current?.focus()
          } else {
            setImmediate(() => {
              ipc.access('MainWindow')?.ipcFocusPlugin?.(plugin.id)
            })
          }
        },
      }),
      [checkBrowserWindowExistence, plugin.id],
    )

    useEffect(() => {
      const windowOptions = getPluginWindowRect(plugin)
      const windowFeatures = Object.keys(windowOptions)
        .flatMap((key) => {
          switch (key) {
            case 'x':
              return [`left=${windowOptions.x}`]
            case 'y':
              return [`top=${windowOptions.y}`]
            case 'width':
              return [`width=${windowOptions.width}`]
            case 'height':
              return [`height=${windowOptions.height}`]
            default:
              return []
          }
        })
        .join(',')

      const handleZoom = <P extends ConfigPath>(configPath: P, value: ConfigValue<P>): void => {
        if (configPath === 'poi.appearance.zoom' && typeof value === 'number') {
          if (currentWindowRef.current) {
            currentWindowRef.current.webContents.zoomFactor = value
          }
        }
      }

      const handleTheme = <P extends ConfigPath>(configPath: P, value: ConfigValue<P>): void => {
        if (configPath === 'poi.appearance.theme') {
          setIsDarkTheme(value !== 'light')
        }
      }

      let unsubscribeZoom: (() => void) | undefined
      let unsubscribeTheme: (() => void) | undefined

      try {
        const URL = `${fileUrl(join(ROOT, 'index-plugin.html'))}?${plugin.id}`
        const externalWindow = open(
          URL,
          `plugin[${plugin.id}]`,
          windowFeatures + ',nodeIntegration=no',
        )
        externalWindowRef.current = externalWindow

        externalWindow?.addEventListener('DOMContentLoaded', () => {
          if (!externalWindowRef.current) return
          const currentWindow = BrowserWindow.getAllWindows().find((a) =>
            a.webContents.getURL().endsWith(plugin.id),
          )
          currentWindow?.once('ready-to-show', () => {
            restoreWindowState(currentWindow, config.get(`plugin.${plugin.id}.bounds`))
            currentWindow.show()
          })
          currentWindowRef.current = currentWindow
          externalWindowRef.current.document.head.innerHTML = `<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="script-src https://www.google-analytics.com 'self' file://* 'unsafe-inline'">
${stylesheetTagsWithID}${stylesheetTagsWithHref}`
          if (process.platform === 'darwin') {
            const div = document.createElement('div')
            div.style.position = 'absolute'
            div.style.top = '0'
            div.style.height = '23px'
            div.style.width = '100%'
            div.style.setProperty('-webkit-app-region', 'drag')
            div.style.setProperty('pointer-events', 'none')
            externalWindowRef.current.document.body.appendChild(div)
          } else if (currentWindow) {
            currentWindow.setMenu(appMenu)
            currentWindow.setAutoHideMenuBar(true)
            currentWindow.setMenuBarVisibility(false)
          }
          externalWindowRef.current.document.body.appendChild(containerEl)
          externalWindowRef.current.document.title = plugin.name
          externalWindowRef.current.isWindowMode = true
          loadStyle(externalWindowRef.current.document, currentWindow, false)
          const { stopFileNavigate }: typeof WebContentUtils =
            remote.require('./lib/webcontent-utils')
          stopFileNavigate(currentWindow?.webContents.id ?? -1)
          if (currentWindow) {
            unwatchBoundsRef.current = watchWindowBounds(currentWindow, (state) => {
              config.set(`plugin.${plugin.id}.bounds`, state)
            })
          }
          currentWindowRef.current?.once('close', () => {
            try {
              closeWindowPortal()
            } catch (e) {
              console.error(e)
            }
          })
          const initialZoom = config.get('poi.appearance.zoom', 1)
          if (currentWindow) {
            currentWindow.webContents.zoomFactor = initialZoom
          }
          setLoaded(true)
          setWindowId(currentWindow?.id)
        })

        unsubscribeZoom = subscribeConfigSet(handleZoom)
        unsubscribeTheme = subscribeConfigSet(handleTheme)
      } catch (e) {
        console.error(e)
        closeWindowPortal()
      }

      return () => {
        unsubscribeZoom?.()
        unsubscribeTheme?.()
        unwatchBoundsRef.current?.()
        unwatchBoundsRef.current = undefined
        try {
          if (externalWindowRef.current) {
            externalWindowRef.current.onbeforeunload = null
            const win = currentWindowRef.current
            if (win && !win.isDestroyed()) {
              win.setClosable(true)
              externalWindowRef.current.close()
            }
          }
        } catch (e) {
          console.error(e)
        }
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    if (
      !loaded ||
      !externalWindowRef.current ||
      externalWindowRef.current.closed ||
      !checkBrowserWindowExistence()
    )
      return null

    const mountPoint = externalWindowRef.current.document.querySelector('#plugin-mountpoint')
    if (!mountPoint) return null

    const showCustomTitleBar = config.get(
      'poi.appearance.customtitlebar',
      process.platform === 'win32' || process.platform === 'linux',
    )

    return ReactDOM.createPortal(
      <WindowEnv.Provider
        value={{
          window: externalWindowRef.current,
          mountPoint: containerEl,
        }}
      >
        <BlueprintProvider portalContainer={containerEl}>
          <StyleSheetManager target={externalWindowRef.current.document.head}>
            {showCustomTitleBar && currentWindowRef.current ? (
              <TitleBar
                icon={join(
                  ROOT,
                  'assets',
                  'icons',
                  isDarkTheme ? 'poi_monochrome_dark.svg' : 'poi_monochrome.svg',
                )}
                browserWindowId={currentWindowRef.current.id}
                {...(pinned
                  ? {
                      disableClose: true,
                      disableMaximize: true,
                      disableMinimize: true,
                    }
                  : undefined)}
              >
                {titleExtra}
              </TitleBar>
            ) : (
              <FloatContainer>{titleExtra}</FloatContainer>
            )}
            <PoiAppTabpane className="poi-app-tabpane" ref={pluginContainer}>
              <PluginWrap key={plugin.id} plugin={plugin} />
            </PoiAppTabpane>
          </StyleSheetManager>
        </BlueprintProvider>
      </WindowEnv.Provider>,
      mountPoint,
    )
  },
)

PluginWindowWrap.displayName = 'PluginWindowWrap'
