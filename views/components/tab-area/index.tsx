import type { Tabs } from '@blueprintjs/core'
import type { ConfigStringPath } from 'lib/config'
import type { UpdateMainTouchbar } from 'lib/touchbar'
import type { ResizableAreaHandle } from 'react-resizable-area'
import type { RootState } from 'views/redux/reducer-factory'
import type { Plugin } from 'views/services/plugin-manager'

import * as remote from '@electron/remote'
import * as Sentry from '@sentry/electron/renderer'
import classNames from 'classnames'
import { get } from 'lodash'
import React, { Component, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useDispatch, useSelector } from 'react-redux'
import { ResizableArea } from 'react-resizable-area'
import { config, ipc } from 'views/env'
import { subscribeConfigSet } from 'views/env-parts/config-events'
import { createTabSwitchAction } from 'views/redux/actions/ui'
import { getPluginExports, getPluginLauncher } from 'views/services/plugin-manager/runtime'

import type { PluginWindowWrapHandle } from './plugin-window-wrapper'
import type { TabContentsUnionHandle } from './tab-contents-union'

import { LeftPanel } from './left-panel'
import { sortPlugins } from './plugin-order'
import { RightPanel } from './right-panel'
import { PinButton, PoiTabsContainer } from './styles'
import { isPluginTab } from './tab-keys'
import { useAutoSwitch } from './use-auto-switch'
import { useTabKeyboard } from './use-tab-keyboard'

interface SizeOption {
  px?: number
  percent?: number
}

const emptyPluginConfig: Record<string, never> = {}

/**
 * Smallest share either side of a split keeps, so the splitter can never drag one panel out of
 * sight (or squeeze the nav below its icon-only width).
 */
const MIN_SPLIT_WIDTH = 240
const MIN_SPLIT_HEIGHT = 120
const emptySizeOption: SizeOption = { px: 0, percent: 50 }

interface ResizableAreaConfig {
  className?: string
  minimumWidth?: SizeOption
  minimumHeight?: SizeOption
  maximumWidth?: SizeOption
  maximumHeight?: SizeOption
  defaultWidth?: SizeOption
  defaultHeight?: SizeOption
  initWidth?: SizeOption
  initHeight?: SizeOption
  disable?: { width: boolean; height: boolean }
  onResized?: (size: { width: SizeOption; height: SizeOption }) => void
}

const getResizableAreaProps = ({
  editable,
  doubleTabbed,
  mainPanelWidth,
  verticalDoubleTabbed,
  mainPanelHeight,
}: {
  editable: boolean
  doubleTabbed: boolean
  mainPanelWidth: SizeOption
  verticalDoubleTabbed: boolean
  mainPanelHeight: SizeOption
}): ResizableAreaConfig => {
  if (!doubleTabbed) {
    return {
      minimumWidth: { px: 0, percent: 100 },
      defaultWidth: { px: 0, percent: 50 },
      initWidth: mainPanelWidth,
      minimumHeight: { px: 0, percent: 100 },
      initHeight: { px: 0, percent: 100 },
      disable: { width: true, height: true },
      onResized: ({ width }) =>
        config.set('poi.tabarea.mainpanelwidth', {
          px: width.px ?? 0,
          percent: width.percent ?? 0,
        }),
    }
  }

  if (verticalDoubleTabbed) {
    return {
      className: classNames({ 'height-resize': editable }),
      minimumWidth: { px: 0, percent: 100 },
      defaultHeight: { px: 0, percent: 50 },
      initHeight: mainPanelHeight,
      minimumHeight: { px: MIN_SPLIT_HEIGHT, percent: 0 },
      maximumHeight: { px: -MIN_SPLIT_HEIGHT, percent: 100 },
      initWidth: { px: 0, percent: 100 },
      disable: { width: true, height: !editable },
      onResized: ({ height }) =>
        config.set('poi.tabarea.mainpanelheight', {
          px: height.px ?? 0,
          percent: height.percent ?? 0,
        }),
    }
  }

  return {
    className: classNames({ 'width-resize': editable }),
    minimumWidth: { px: MIN_SPLIT_WIDTH, percent: 0 },
    maximumWidth: { px: -MIN_SPLIT_WIDTH, percent: 100 },
    defaultWidth: { px: 0, percent: 50 },
    initWidth: mainPanelWidth,
    minimumHeight: { px: 0, percent: 100 },
    initHeight: { px: 0, percent: 100 },
    disable: { width: !editable, height: true },
    onResized: ({ width }) =>
      config.set('poi.tabarea.mainpanelwidth', {
        px: width.px ?? 0,
        percent: width.percent ?? 0,
      }),
  }
}

declare global {
  interface Window {
    openSettings?: () => void
  }
}

const ControlledTabAreaFC = (): React.ReactElement => {
  const { t } = useTranslation(['setting', 'others'])

  const rawPlugins = useSelector((state: RootState) => state.plugins)
  const windowmode = useSelector(
    (state: RootState) => state.config.poi?.plugin?.windowmode ?? emptyPluginConfig,
  )
  const favorite = useSelector(
    (state: RootState) => state.config.poi?.plugin?.favorite ?? emptyPluginConfig,
  )
  const pluginOrder = useSelector((state: RootState) => state.config.poi?.plugin?.order)
  const pinConfig = useSelector(
    (state: RootState) => state.config.poi?.plugin?.pin ?? emptyPluginConfig,
  )
  const activePluginName = useSelector((state: RootState): string => {
    const fromState = state?.ui?.activePluginName
    if (fromState != null) return fromState
    const wm = state.config.poi?.plugin?.windowmode ?? {}
    const allPlugins = state.plugins
    const visibleActivePlugins = allPlugins.filter(
      (plugin) => plugin.enabled && !get(wm, plugin.id, false),
    )
    return visibleActivePlugins[0]?.id ?? ''
  })
  const doubleTabbed = useSelector(
    (state: RootState): boolean => state.config.poi?.tabarea?.double ?? false,
  )
  const verticalDoubleTabbed = useSelector(
    (state: RootState): boolean => state.config.poi?.tabarea?.vertical ?? false,
  )
  const activeMainTab = useSelector(
    (state: RootState): string => state.ui?.activeMainTab ?? 'main-view',
  )
  const mainPanelWidth = useSelector(
    (state: RootState): SizeOption => state.config.poi?.tabarea?.mainpanelwidth ?? emptySizeOption,
  )
  const mainPanelHeight = useSelector(
    (state: RootState): SizeOption => state.config.poi?.tabarea?.mainpanelheight ?? emptySizeOption,
  )
  const editable = useSelector(
    (state: RootState): boolean => state.config.poi?.layout?.editable ?? false,
  )
  const [openedWindow, setOpenedWindow] = useState<Record<string, boolean>>({})

  const tabsRef = useRef<Tabs | null>(null)
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const resizeContainerRef = useRef<HTMLDivElement | null>(null)
  const mainTabKeyUnionRef = useRef<TabContentsUnionHandle | null>(null)
  const tabKeyUnionRef = useRef<TabContentsUnionHandle | null>(null)
  const resizableAreaRef = useRef<ResizableAreaHandle | null>(null)
  const windowRefs = useRef<Record<string, PluginWindowWrapHandle | null>>({})

  const dispatch = useDispatch()

  const dispatchTabChangeEvent = useCallback(
    (tabInfo: { activeMainTab?: string; activePluginName?: string }, autoSwitch = false): void => {
      dispatch(createTabSwitchAction({ tabInfo, autoSwitch }))
    },
    [dispatch],
  )

  useLayoutEffect(() => {
    return () => {
      dispatchTabChangeEvent({ activeMainTab: 'main-view' })
    }
  }, [doubleTabbed, dispatchTabChangeEvent])

  const plugins = sortPlugins(rawPlugins, pluginOrder, favorite)

  const isWindowMode = useCallback(
    (plugin: Plugin): boolean =>
      windowmode?.[plugin.id] != null ? windowmode[plugin.id] : (plugin.windowMode ?? false),
    [windowmode],
  )

  const tabbedPlugins = plugins.filter(
    (plugin) =>
      plugin.enabled &&
      !getPluginLauncher(plugin) &&
      !plugin.windowURL &&
      !isWindowMode(plugin) &&
      getPluginExports(plugin).reactClass,
  )

  const listedPlugins = plugins.filter(
    (plugin) =>
      plugin.enabled &&
      (getPluginLauncher(plugin) || plugin.windowURL || getPluginExports(plugin).reactClass),
  )

  const selectTab = useCallback(
    (key: string, autoSwitch = false): void => {
      if (!key) return
      let tabInfo: { activeMainTab?: string; activePluginName?: string } = {}
      const mainTabUnionRef = doubleTabbed ? mainTabKeyUnionRef : tabKeyUnionRef
      if (mainTabUnionRef.current?.findChildByKey(key)) {
        tabInfo = { ...tabInfo, activeMainTab: key }
      }
      if (isPluginTab(key) && tabKeyUnionRef.current?.findChildByKey(key)) {
        tabInfo = { ...tabInfo, activePluginName: key }
      }
      dispatchTabChangeEvent(tabInfo, autoSwitch)
    },
    [doubleTabbed, dispatchTabChangeEvent],
  )

  const handleSelectTab = useCallback(
    (key: string): void => selectTab(key === 'plugin' ? activePluginName : key),
    [selectTab, activePluginName],
  )

  const handleSetTabOffset = useCallback(
    (offset: number): void => {
      const keys = tabKeyUnionRef.current?.childrenKey() ?? []
      const nowIndex = keys.indexOf(doubleTabbed ? activePluginName : activeMainTab)
      selectTab(keys[(nowIndex + keys.length + offset) % keys.length] ?? '')
    },
    [doubleTabbed, activePluginName, activeMainTab, selectTab],
  )

  const { register: registerKeyboard } = useTabKeyboard({
    onCtrlTab: useCallback(() => selectTab('main-view'), [selectTab]),
    onShiftTab: useCallback(() => handleSetTabOffset(-1), [handleSetTabOffset]),
    onTab: useCallback(() => handleSetTabOffset(1), [handleSetTabOffset]),
    onNumberKey: useCallback(
      (num: number): void => {
        const keys = ['main-view', 'ship-view', ...plugins.map((p) => p.id)]
        selectTab(keys[num - 1] ?? '')
      },
      [plugins, selectTab],
    ),
  })

  const { handleResponse } = useAutoSwitch({ plugins, selectTab })

  const openWindow = useCallback(
    (plugin: Plugin): void => {
      if (!openedWindow[plugin.id]) {
        setOpenedWindow((prev) => ({ ...prev, [plugin.id]: true }))
      } else {
        windowRefs.current[plugin.id]?.focusWindow()
      }
    },
    [openedWindow],
  )

  const closeWindow = useCallback((plugin: Plugin): void => {
    setOpenedWindow((prev) => ({ ...prev, [plugin.id]: false }))
  }, [])

  const handlePluginPin = useCallback(
    (plugin: Plugin): void => {
      const currentPinConfig = pinConfig?.[plugin.id]
      if (currentPinConfig) {
        config.delete(`poi.plugin.pin.${plugin.id}`)
        return
      }
      const parentBounds = remote.getCurrentWindow().getBounds()
      const pluginWindow = remote.BrowserWindow.getAllWindows().find((win) =>
        win.webContents.getURL().includes(`?${plugin.id}`),
      )
      if (pluginWindow) {
        const pluginBounds = pluginWindow.getBounds()
        config.set(`poi.plugin.pin.${plugin.id}`, {
          deltaX: pluginBounds.x - parentBounds.x,
          deltaY: pluginBounds.y - parentBounds.y,
          width: pluginBounds.width,
          height: pluginBounds.height,
        })
      } else {
        const pluginBounds = config.get(`plugin.${plugin.id}.bounds`, {
          x: parentBounds.x + 50,
          y: parentBounds.y + 50,
          width: 800,
          height: 600,
        })
        config.set(`poi.plugin.pin.${plugin.id}`, {
          deltaX: pluginBounds.x - parentBounds.x,
          deltaY: pluginBounds.y - parentBounds.y,
          width: pluginBounds.width,
          height: pluginBounds.height,
        })
      }
    },
    [pinConfig],
  )

  const getPinButton = useCallback(
    (plugin: Plugin) => {
      const isPinned = !!pinConfig?.[plugin.id]
      return (
        <PinButton
          icon={isPinned ? 'pin' : 'unpin'}
          active={isPinned}
          variant="minimal"
          onClick={() => handlePluginPin(plugin)}
          title={isPinned ? t('setting:Unpin') : t('setting:Pin')}
          size="small"
        />
      )
    },
    [pinConfig, handlePluginPin, t],
  )

  const handleConfig = useCallback(
    <P extends ConfigStringPath>(path: P): void => {
      if (!path.startsWith('poi.tabarea')) return
      if (config.get('poi.tabarea.vertical', false)) {
        resizableAreaRef.current?.setSize({
          width: { px: 0, percent: 100 },
          height: mainPanelHeight,
        })
      } else {
        resizableAreaRef.current?.setSize({
          width: mainPanelWidth,
          height: { px: 0, percent: 100 },
        })
      }
    },
    [mainPanelHeight, mainPanelWidth],
  )

  const ipcFocusPlugin = useCallback(
    (id: string): void => {
      const tgt = plugins.find((p) => p.id === id)
      if (!tgt || !tgt.enabled) return
      if (!isWindowMode(tgt)) {
        remote.getCurrentWindow().focus()
        handleSelectTab(id)
      } else {
        openWindow(tgt)
      }
    },
    [plugins, isWindowMode, handleSelectTab, openWindow],
  )

  // The registrations below happen once on mount, so they must not close over
  // a stale render's handlers. Keep the latest ones in a ref and call through it.
  const latestRef = useRef({ selectTab, ipcFocusPlugin, handleConfig, activePluginName, plugins })
  useLayoutEffect(() => {
    latestRef.current = { selectTab, ipcFocusPlugin, handleConfig, activePluginName, plugins }
  })

  useEffect(() => {
    const onConfigSet = (path: ConfigStringPath) => latestRef.current.handleConfig(path)
    const onTouchbarTab = (_event: unknown, message: number) => {
      const {
        activePluginName: activePlugin,
        plugins: allPlugins,
        selectTab: select,
      } = latestRef.current
      const keys = ['main-view', 'ship-view', activePlugin || allPlugins[0]?.id]
      select(keys[message] ?? '')
    }

    registerKeyboard()
    window.addEventListener('game.start', registerKeyboard)
    window.addEventListener('game.response', handleResponse)
    window.openSettings = () => latestRef.current.selectTab('settings')
    ipc.register('MainWindow', {
      ipcFocusPlugin: (id: string) => latestRef.current.ipcFocusPlugin(id),
    })

    if (process.platform === 'darwin') {
      require('electron').ipcRenderer.on('touchbartab', onTouchbarTab)
    }

    const unsubscribeConfigSet = subscribeConfigSet(onConfigSet)

    return () => {
      window.removeEventListener('game.start', registerKeyboard)
      window.removeEventListener('game.response', handleResponse)
      ipc.unregisterAll('MainWindow')
      unsubscribeConfigSet()
      if (process.platform === 'darwin') {
        require('electron').ipcRenderer.removeListener('touchbartab', onTouchbarTab)
      }
    }
    // eslint-disable-next-line react-hooks-js/exhaustive-deps
  }, [])

  useEffect(() => {
    if (process.platform === 'darwin') {
      const activePlugin: Partial<Plugin> =
        tabbedPlugins.find((p) => p.id === activePluginName) ?? tabbedPlugins[0] ?? {}
      const updateMainTouchbar: UpdateMainTouchbar =
        remote.require('./lib/touchbar').updateMainTouchbar
      updateMainTouchbar(
        t('main:Overview'),
        t('main:Fleet'),
        activePlugin.name || t('others:Plugins'),
        activeMainTab,
        t('others:Plugins'),
      )
    }
  }, [activeMainTab, activePluginName, t, tabbedPlugins])

  // open pinned plugin windows
  useEffect(() => {
    for (const pluginId in pinConfig) {
      if (!openedWindow[pluginId]) {
        const plugin = plugins.find((p) => p.id === pluginId)
        // eslint-disable-next-line react-hooks-js/set-state-in-effect
        if (plugin) openWindow(plugin)
      }
    }
  }, [pinConfig, openWindow, plugins, openedWindow])

  // When the active plugin moves to window mode, switch to the nearest available tabbed plugin
  useEffect(() => {
    if (!activePluginName) return
    if (tabbedPlugins.some((p) => p.id === activePluginName)) return
    if (tabbedPlugins.length === 0) return

    const fallback = tabbedPlugins[0]
    const tabInfo: { activeMainTab?: string; activePluginName?: string } = {
      activePluginName: fallback.id,
    }
    if (activeMainTab === activePluginName) {
      tabInfo.activeMainTab = fallback.id
    }
    dispatchTabChangeEvent(tabInfo, true)
  }, [tabbedPlugins, activePluginName, activeMainTab, dispatchTabChangeEvent])

  const activePlugin: Partial<Plugin> =
    tabbedPlugins.find((p) => p.id === activePluginName) ?? tabbedPlugins[0] ?? {}

  const resizableAreaProps = getResizableAreaProps({
    editable,
    doubleTabbed,
    mainPanelWidth,
    verticalDoubleTabbed,
    mainPanelHeight,
  })

  const windowModePlugins = plugins.filter(
    (plugin) => plugin.enabled && isWindowMode(plugin) && openedWindow[plugin.id],
  )

  const sharedPanelProps = {
    activePlugin,
    tabbedPlugins,
    listedPlugins,
    activeMainTab,
    isWindowMode,
    onOpenWindow: openWindow,
    onSelectTab: handleSelectTab,
    handlePluginPin,
  }

  return (
    <PoiTabsContainer
      className="poi-tabs-container"
      double={doubleTabbed}
      vertical={verticalDoubleTabbed}
      ref={resizeContainerRef}
    >
      <ResizableArea
        ref={resizableAreaRef}
        // eslint-disable-next-line react-hooks-js/refs
        parentContainer={resizeContainerRef.current ?? undefined}
        {...resizableAreaProps}
      >
        <LeftPanel
          {...sharedPanelProps}
          doubleTabbed={doubleTabbed}
          activePluginName={activePluginName}
          windowModePlugins={windowModePlugins}
          pinConfig={pinConfig ?? {}}
          windowRefs={windowRefs}
          onCloseWindow={closeWindow}
          getPinButton={getPinButton}
          tabsRef={tabsRef}
          tabKeyUnionRef={tabKeyUnionRef}
          mainTabKeyUnionRef={mainTabKeyUnionRef}
          triggerRef={triggerRef}
        />
      </ResizableArea>
      {doubleTabbed && (
        <RightPanel
          {...sharedPanelProps}
          activePluginName={activePluginName}
          tabKeyUnionRef={tabKeyUnionRef}
          triggerRef={triggerRef}
        />
      )}
    </PoiTabsContainer>
  )
}

interface ErrorBoundaryState {
  hasError: boolean
  error?: Error
  info?: React.ErrorInfo
  eventId?: string
}

export class ControlledTabArea extends Component<object, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false }
  private _recoveryCount = 0

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error(error, info)
    Sentry.withScope((scope) => {
      scope.setExtra('componentStack', info.componentStack)
      scope.setTag('area', 'poi')
      const eventId = Sentry.captureException(error)
      this.setState({ hasError: true, error, info, eventId })
    })
    // Auto-recover from transient errors (e.g. cleanup errors when closing a plugin
    // window). Rate-limited to prevent infinite crash-recovery loops from genuine bugs.
    if (this._recoveryCount < 3) {
      this._recoveryCount++
      setTimeout(() => this.setState({ hasError: false }), 0)
    }
  }

  render(): React.ReactNode {
    if (this.state.hasError) return <div />
    return <ControlledTabAreaFC />
  }
}
