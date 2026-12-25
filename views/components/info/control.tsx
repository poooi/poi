import type * as TouchBarUtil from 'lib/touchbar'
import type { RootState } from 'views/redux/reducer-factory'

import {
  Button,
  ContextMenu,
  type IconName,
  Menu,
  MenuDivider,
  MenuItem,
  Popover,
  Position,
  Tooltip,
} from '@blueprintjs/core'
import * as remote from '@electron/remote'
import { shell, nativeImage, ipcRenderer, type IpcRendererEvent } from 'electron'
import fs from 'fs-extra'
import { padStart } from 'lodash'
import path from 'path'
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { useSelector } from 'react-redux'
import { css, styled } from 'styled-components'
import { CustomTag } from 'views/components/etc/custom-tag'
import { openSettingsPage, SETTINGS_TAB_DISPLAY } from 'views/components/settings/navigation'
import { getStore } from 'views/create-store'
import { config } from 'views/env'
import { subscribeConfigSet } from 'views/env-parts/config-events'
import { toggleModal } from 'views/env-parts/modal'
import { error, success } from 'views/services/alert'
import { writeClipboardImage } from 'views/services/clipboard'
import { gameRefreshPage, gameReload } from 'views/services/utils'

import { AlternateIcon } from './alternate-icon'
import { arrangeControlBar, type ControlActionId, type ControlButtonSlot } from './control-layout'
import { resetControlLayout, useControlLayout } from './use-control-layout'

const { openExternal } = shell

const openItemAsync = (dir: string, source?: string | null) => {
  openExternal(`file://${dir}`, {}).catch((err: Error) => {
    const prefix = (source && `${source}: `) || ''
    console.error(`${prefix}Failed to open item "${dir}" asynchronously`, err)
  })
}

// delay + duration of PoiControlTag's transition below
const EXTEND_TRANSITION_MS = 200 + 300

/** Width of one minimal toolbar button, the chevron included. */
const BUTTON_WIDTH = 30

/** Anchor of the control bar group on the display settings page. */
export const CONTROL_BAR_SETTINGS_ANCHOR = 'settings-control-bar'

const PoiControlTag = styled(CustomTag)<{
  $width: number
  onTransitionEnd?: (e: React.TransitionEvent<HTMLElement>) => void
}>`
  width: 0;
  transition: 0.3s 0.2s;
  display: flex;
  flex-direction: row;
  ${({ $width }) => css`
    flex: 0 0 ${$width}px;
  `}
`

const PoiControlInner = styled.div`
  white-space: nowrap;
  overflow: hidden;
  flex: 1;
`

interface ControlItem {
  onClick: (event: React.MouseEvent) => void
  onContextMenu?: (event: React.MouseEvent) => void
  label: string
  icon: IconName
  /** Badge on the button itself: a separated alternate action. */
  badge?: IconName
  /** Label of the right-click action, shown on the popped-up alternate button. */
  altLabel?: string
  /** Badge overlaid on the alternate button's icon. */
  altIcon?: IconName
}

/**
 * Both overlays open on the same delay, so the alternate button arrives with
 * the tooltip rather than trailing behind it.
 */
const HOVER_OPEN_DELAY = 100

/** Slide duration of the alternate popup; mirrored in `.poi-control-alt-portal`. */
const TRANSITION_DURATION = 100

/**
 * Distance from the button to its tooltip. A column with an alternate action
 * clears the popup that occupies the space right above the button; the popup
 * opens on the same delay as the tooltip, so this stays constant instead of
 * following the popup's open state and moving the tooltip mid-hover.
 */
const offsetModifiers = (distance: number) => ({
  offset: { options: { offset: [0, distance] as [number, number] } },
})
const alternateOffset = offsetModifiers(42)
const plainOffset = offsetModifiers(8)

const ControlButton = ({
  item: { onClick, onContextMenu, label, icon, badge, altLabel, altIcon },
  column,
  disabled,
  activeLabel,
  onLabel,
  onLabelEnd,
}: {
  item: ControlItem
  /** Key of this button's column, which owns the tooltip while hovered. */
  column: string
  /** Suppress both overlays while the toolbar is sliding open or shut. */
  disabled: boolean
  /** Label this column is currently showing, or null when another column is. */
  activeLabel: string | null
  onLabel: (column: string, text: string) => void
  onLabelEnd: () => void
}) => {
  // While it slides, the popup lies over the button it came from, so a click
  // landing in that window would fire the alternate action when the primary
  // one was aimed at (or the reverse on the way out). Ignore clicks until it
  // settles -- blanking the popup's pointer events instead would also blank
  // the hover tracking that keeps it open and hands the label over.
  const settledAtRef = useRef(0)

  const handleAlternateClick = useCallback(
    (event: React.MouseEvent) => {
      if (Date.now() < settledAtRef.current) return
      onContextMenu?.(event)
    },
    [onContextMenu],
  )

  const holdClicks = useCallback(() => {
    settledAtRef.current = Date.now() + TRANSITION_DURATION
  }, [])

  const alternate = onContextMenu && altIcon && (
    <Button
      aria-label={altLabel ?? label}
      icon={<AlternateIcon icon={icon} badge={altIcon} />}
      onClick={handleAlternateClick}
      onMouseEnter={() => onLabel(column, altLabel ?? label)}
      onMouseLeave={onLabelEnd}
      onFocus={() => onLabel(column, altLabel ?? label)}
      onBlur={onLabelEnd}
      minimal
    />
  )

  // The tooltip has to sit outside the popover, not inside it: Popover
  // force-disables a Tooltip child of its own while it is open, which would
  // kill the label the moment the alternate button appears. Both wrap the
  // button in a target element of their own, so the tooltip still anchors to
  // the button's column, and neither clones away the handlers below.
  return (
    <Tooltip
      // never empty: an empty content makes Popover skip the overlay entirely
      content={activeLabel ?? label}
      isOpen={!disabled && activeLabel != null}
      position={Position.TOP}
      modifiers={alternate ? alternateOffset : plainOffset}
    >
      <Popover
        content={alternate || undefined}
        disabled={disabled || !alternate}
        interactionKind="hover"
        placement="top"
        minimal
        portalClassName="poi-control-alt-portal"
        hoverOpenDelay={HOVER_OPEN_DELAY}
        // leaves with the tooltip; travel between the button and the popup is
        // already covered by Popover's own event-queue flush, not by this delay
        hoverCloseDelay={0}
        // the outgoing popup has to be gone before the next column's opens,
        // otherwise two alternate buttons are on screen at once
        transitionDuration={TRANSITION_DURATION}
        onOpening={holdClicks}
        onClosing={holdClicks}
      >
        <Button
          aria-label={label}
          icon={badge ? <AlternateIcon icon={icon} badge={badge} /> : icon}
          onClick={onClick}
          onContextMenu={onContextMenu}
          onMouseEnter={() => onLabel(column, label)}
          onMouseLeave={onLabelEnd}
          onFocus={() => onLabel(column, label)}
          onBlur={onLabelEnd}
          minimal
        />
      </Popover>
    </Tooltip>
  )
}

const formatDate = (date: Date): string => {
  const pad2 = (x: number) => padStart(String(x), 2, '0')
  const yyyy = date.getFullYear()
  const mm = pad2(date.getMonth() + 1)
  const dd = pad2(date.getDate())
  const datePart = `${yyyy}-${mm}-${dd}`
  const hh = pad2(date.getHours())
  const min = pad2(date.getMinutes())
  const ss = pad2(date.getSeconds())
  const timePart = `${hh}.${min}.${ss}`
  return `${datePart}T${timePart}`
}

const editableConfigList = [
  'poi.mainpanel.layout',
  'poi.webview.ratio.horizontal',
  'poi.webview.ratio.vertical',
  'poi.tabarea.overlaypanelwidth',
  'poi.tabarea.mainpanelwidth',
  'poi.tabarea.mainpanelheight',
]

export const PoiControl = () => {
  const { t } = useTranslation()
  const muted = useSelector((state: RootState) => state.config?.poi?.content?.muted ?? false)
  const editable = useSelector((state: RootState) => state.config?.poi?.layout?.editable ?? false)
  const layout = useControlLayout()
  const bar = useMemo(() => arrangeControlBar(layout), [layout])

  const [extend, setExtend] = useState(false)
  const [transition, setTransition] = useState(false)
  // Which column owns the tooltip, and what it reads. Held for the whole row so
  // that claiming it for one column drops it from the previous one in the same
  // update -- per-column state let both linger on screen together.
  const [activeColumn, setActiveColumn] = useState<[string, string] | null>(null)
  const labelTimeoutRef = useRef(0)
  const editableTimeoutRef = useRef(0)
  const extendTimeoutRef = useRef(0)
  const propsRef = useRef({ muted, editable, t })
  // eslint-disable-next-line react-hooks-js/refs
  propsRef.current = { muted, editable, t }

  const handleLabel = useCallback((column: string, text: string) => {
    clearTimeout(labelTimeoutRef.current)
    labelTimeoutRef.current = window.setTimeout(
      () => setActiveColumn([column, text]),
      HOVER_OPEN_DELAY,
    )
  }, [])

  // Reaching the alternate button means leaving the main one. Hold the label
  // across that gap so it hands over instead of closing and reopening.
  const handleLabelEnd = useCallback(() => {
    clearTimeout(labelTimeoutRef.current)
    labelTimeoutRef.current = window.setTimeout(() => setActiveColumn(null), HOVER_OPEN_DELAY)
  }, [])

  const disableEditableMsg = useCallback(() => {
    clearTimeout(editableTimeoutRef.current)
    editableTimeoutRef.current = window.setTimeout(() => {
      config.set('poi.layout.editable', false)
      window.toast(propsRef.current.t('You can unlock it manually'), {
        title: propsRef.current.t('Panel locked'),
      })
    }, 60000)
  }, [])

  const enableEditableMsg = useCallback(() => {
    window.toast(
      propsRef.current.t('If no changes, panel will be locked automatically in 1 minute'),
      { title: propsRef.current.t('Panel unlocked') },
    )
    disableEditableMsg()
  }, [disableEditableMsg])

  const handleSetMuted = useCallback(() => {
    config.set('poi.content.muted', !propsRef.current.muted)
  }, [])

  const handleSetEditable = useCallback(() => {
    if (!propsRef.current.editable) {
      enableEditableMsg()
    } else {
      clearTimeout(editableTimeoutRef.current)
    }
    config.set('poi.layout.editable', !propsRef.current.editable)
  }, [enableEditableMsg])

  const handleConfigChange = useCallback(
    (_path: string, _value: unknown) => {
      if (editableConfigList.includes(_path) && propsRef.current.editable) {
        disableEditableMsg()
      }
    },
    [disableEditableMsg],
  )

  const handleScreenshotFailure = useCallback((err?: unknown) => {
    if (err) console.error(err)
    error(propsRef.current.t('Failed to save the screenshot'))
  }, [])

  const handleScreenshotCaptured = useCallback(
    async (dataURL: string, toClipboard?: boolean) => {
      const screenshotPath = config.get(
        'poi.misc.screenshot.path',
        `${remote.getGlobal('DEFAULT_SCREENSHOT_PATH')}`,
      )!
      const usePNG = config.get('poi.misc.screenshot.format', 'png') === 'png'
      if (toClipboard) {
        // The renderer has no clipboard module in Electron 44, so the main
        // process builds the image and writes it.
        try {
          const copied = await writeClipboardImage(dataURL)
          if (!copied) {
            handleScreenshotFailure(new Error('Failed to write the screenshot to the clipboard'))
            return
          }
          success(propsRef.current.t('screenshot saved to clipboard'))
        } catch (error) {
          handleScreenshotFailure(error)
        }
      } else {
        const image = nativeImage.createFromDataURL(dataURL)
        const buf = usePNG ? image.toPNG() : image.toJPEG(80)
        const date = formatDate(new Date())
        const filename = path.join(screenshotPath, `${date}.${usePNG ? 'png' : 'jpg'}`)
        try {
          await fs.ensureDir(screenshotPath)
          await fs.writeFile(filename, buf)
          success(`${propsRef.current.t('screenshot saved to')} ${filename}`)
        } catch (error) {
          handleScreenshotFailure(error)
        }
      }
    },
    [handleScreenshotFailure],
  )

  const handleCapturePageOverWebContent = useCallback(
    async (toClipboard?: boolean) => {
      const { width, height } = getStore('layout.webview')
      const webContentId = getStore('layout.webview.ref')?.getWebContentsId()
      if (webContentId == null) {
        handleScreenshotFailure(new Error('WebContent is not available'))
        return
      }
      const actualSize = { width: Math.round(width), height: Math.round(height) }
      const rect = {
        x: 0,
        y: 0,
        width: Math.floor(width * devicePixelRatio),
        height: Math.floor(height * devicePixelRatio),
      }
      try {
        const dataURL =
          (await ipcRenderer.invoke('screenshot::get', webContentId, rect, actualSize)) ||
          (await remote.webContents.fromId(webContentId)?.capturePage(rect))
            ?.resize(actualSize)
            ?.toDataURL()
        handleScreenshotCaptured(dataURL, toClipboard)
      } catch (error) {
        handleScreenshotFailure(error)
      }
    },
    [handleScreenshotCaptured, handleScreenshotFailure],
  )

  const handleCapturePageOverCanvas = useCallback(
    async (toClipboard?: boolean) => {
      const ref = getStore('layout.webview.ref')
      const webContents = ref?.getWebContents()
      if (!webContents) {
        await handleCapturePageOverWebContent(toClipboard)
        return
      }
      const dataURL = `${await webContents.executeJavaScript(`capture(${!!toClipboard})`)}`
      if (!dataURL) {
        await handleCapturePageOverWebContent(toClipboard)
      } else {
        await handleScreenshotCaptured(dataURL, toClipboard)
      }
    },
    [handleCapturePageOverWebContent, handleScreenshotCaptured],
  )

  const handleCapturePage = useCallback(
    async (toClipboard?: boolean) => {
      if (config.get('poi.misc.screenshot.usecanvas')) {
        handleCapturePageOverCanvas(toClipboard)
      } else {
        handleCapturePageOverWebContent(toClipboard)
      }
    },
    [handleCapturePageOverCanvas, handleCapturePageOverWebContent],
  )

  const handleOpenCacheFolder = useCallback(() => {
    try {
      const dir = config.get('poi.misc.cache.path', `${remote.getGlobal('DEFAULT_CACHE_PATH')}`)
      fs.ensureDirSync(dir)
      fs.ensureDirSync(path.join(dir, 'KanColle'))
      fs.ensureDirSync(path.join(dir, 'ShiroPro'))
      fs.ensureDirSync(path.join(dir, 'Shinken'))
      fs.ensureDirSync(path.join(dir, 'Kanpani'))
      fs.ensureDirSync(path.join(dir, 'FlowerKnightGirls'))
      fs.ensureDirSync(path.join(dir, 'ToukenRanbu'))
      openItemAsync(dir, 'handleOpenCacheFolder')
    } catch (_) {
      toggleModal(propsRef.current.t('Open cache dir'), propsRef.current.t('NoPermission'), [])
    }
  }, [])

  const handleOpenMakaiFolder = useCallback(() => {
    let dir = config.get('poi.misc.cache.path', `${remote.getGlobal('DEFAULT_CACHE_PATH')}`)
    dir = path.join(dir, 'KanColle', 'kcs2', 'resources', 'ship')
    try {
      fs.ensureDirSync(dir)
      openItemAsync(dir, 'handleOpenMakaiFolder')
    } catch (_) {
      toggleModal(propsRef.current.t('Open makai dir'), propsRef.current.t('NoPermission'), [])
    }
  }, [])
  void handleOpenMakaiFolder

  const handleOpenScreenshotFolder = useCallback(() => {
    try {
      const screenshotPath = config.get(
        'poi.misc.screenshot.path',
        `${remote.getGlobal('DEFAULT_SCREENSHOT_PATH')}`,
      )
      if (screenshotPath) {
        fs.ensureDirSync(screenshotPath)
        openItemAsync(screenshotPath, 'handleOpenScreenshotFolder')
      }
    } catch (_) {
      toggleModal(propsRef.current.t('Open screenshot dir'), propsRef.current.t('NoPermission'), [])
    }
  }, [])

  const handleOpenDevTools = useCallback(() => {
    remote.getCurrentWindow().webContents.openDevTools({ mode: 'detach' })
    setTimeout(() => {
      getStore('layout.webview.ref')?.executeJavaScript('window.align()')
    }, 500)
  }, [])

  const handleOpenWebviewDevTools = useCallback(() => {
    getStore('layout.webview.ref')?.openDevTools()
  }, [])

  const handleUnlockWebview = useCallback(() => {
    getStore('layout.webview.ref')?.executeJavaScript('window.unalign()')
  }, [])

  const handleJustifyLayout = useCallback((e: React.MouseEvent) => {
    getStore('layout.webview.ref')?.executeJavaScript('window.align()')
    e.preventDefault()
  }, [])

  const handleRefreshGameDialog = useCallback((e: React.MouseEvent) => {
    if (e.shiftKey) {
      gameRefreshPage()
      return
    }
    toggleModal(
      propsRef.current.t('Confirm Refreshing'),
      <div>
        <Trans i18nKey="RefreshGameDialogTip">
          Are you sure to refresh the game?
          <ul>
            <li>Refresh page is the same as pressing F5.</li>
            <li>
              Reload game reloads only the game frame, this is usually faster but could result in
              catbomb.
            </li>
          </ul>
          Tip: Right clicking on this button reloads the game and Left clicking with Shift key
          pressed refreshes the page, both are <b>without confirmation</b>, use at your own risk.
        </Trans>
      </div>,
      [
        { name: propsRef.current.t('Refresh page'), func: gameRefreshPage, style: 'warning' },
        { name: propsRef.current.t('Reload game'), func: gameReload, style: 'danger' },
      ],
    )
  }, [])

  const handleTouchbar = useCallback(
    (msg: string) => {
      const { toggleRefreshConfirm, renderMainTouchbar }: typeof TouchBarUtil =
        remote.require('./lib/touchbar')
      switch (msg) {
        case 'refresh':
          toggleModal(
            propsRef.current.t('Confirm Refreshing'),
            <div>
              <Trans i18nKey="RefreshGameDialogTip">
                Are you sure to refresh the game?
                <ul>
                  <li>Refresh page is the same as pressing F5.</li>
                  <li>
                    Reload game reloads only the game frame, this is usually faster but could result
                    in catbomb.
                  </li>
                </ul>
                Tip: Right clicking on this button reloads the game and Left clicking with Shift key
                pressed refreshes the page, both are <b>without confirmation</b>, use at your own
                risk.
              </Trans>
            </div>,
            [
              {
                name: propsRef.current.t('Refresh page'),
                func: gameRefreshPage,
                style: 'warning',
              },
              { name: propsRef.current.t('Reload game'), func: gameReload, style: 'danger' },
            ],
            () => renderMainTouchbar(),
          )
          toggleRefreshConfirm(
            propsRef.current.t('Refresh page'),
            propsRef.current.t('Reload game'),
          )
          break
        case 'adjust':
          window.dispatchEvent(new Event('resize'))
          break
        case 'unlock':
          handleUnlockWebview()
          break
        case 'screenshotdir':
          handleOpenScreenshotFolder()
          break
        case 'cachedir':
          handleOpenCacheFolder()
          break
        case 'volume':
          handleSetMuted()
          break
        case 'screenshot':
          handleCapturePage()
          break
        case 'gameReload':
          gameReload()
          break
        case 'gameRefreshPage':
          gameRefreshPage()
          break
        case 'edit':
          handleSetEditable()
          break
        default:
      }
    },
    [
      handleUnlockWebview,
      handleOpenScreenshotFolder,
      handleOpenCacheFolder,
      handleSetMuted,
      handleCapturePage,
      handleSetEditable,
    ],
  )

  const touchbarListener = useCallback(
    (_event: IpcRendererEvent, message: string) => handleTouchbar(message),
    [handleTouchbar],
  )

  useEffect(() => {
    if (propsRef.current.editable) disableEditableMsg()
    const unsubscribeConfigSet = subscribeConfigSet(handleConfigChange)
    if (process.platform === 'darwin') {
      ipcRenderer.addListener('touchbar', touchbarListener)
    }
    return () => {
      clearTimeout(labelTimeoutRef.current)
      clearTimeout(extendTimeoutRef.current)
      unsubscribeConfigSet()
      if (process.platform === 'darwin') {
        ipcRenderer.removeListener('touchbar', touchbarListener)
      }
    }
    // eslint-disable-next-line react-hooks-js/exhaustive-deps
  }, []) // mount-once; handleConfigChange and touchbarListener are stable

  // keep the touchbar icons in sync with the states they reflect; this is a
  // synchronous remote IPC call, so run it as an effect instead of in render
  useEffect(() => {
    if (process.platform === 'darwin') {
      const { updateTouchbarInfoIcons }: typeof TouchBarUtil = remote.require('./lib/touchbar')
      updateTouchbarInfoIcons()
    }
  }, [muted, editable])

  const listItems = useMemo(() => {
    const actions: Record<ControlActionId, ControlItem> = {
      devtools: {
        onClick: handleOpenDevTools,
        onContextMenu: handleOpenWebviewDevTools,
        label: t('Developer Tools'),
        icon: 'console',
        altLabel: t('Game view developer tools'),
        altIcon: 'application',
      },
      screenshot: {
        onClick: () => handleCapturePage(false),
        onContextMenu: () => handleCapturePage(true),
        label: t('Take a screenshot'),
        icon: 'camera',
        altLabel: t('Copy screenshot to clipboard'),
        altIcon: 'clipboard',
      },
      volume: {
        onClick: handleSetMuted,
        label: muted ? t('Volume on') : t('Volume off'),
        icon: muted ? 'volume-off' : 'volume-up',
      },
      cacheDir: {
        onClick: handleOpenCacheFolder,
        label: t('Open cache dir'),
        icon: 'social-media',
      },
      screenshotDir: {
        onClick: handleOpenScreenshotFolder,
        label: t('Open screenshot dir'),
        icon: 'media',
      },
      adjust: {
        onClick: handleJustifyLayout,
        onContextMenu: handleUnlockWebview,
        label: t('Auto adjust'),
        icon: 'fullscreen',
        altLabel: t('Unlock game view'),
        altIcon: 'unlock',
      },
      lock: {
        onClick: handleSetEditable,
        label: editable ? t('Lock panel') : t('Unlock panel'),
        icon: editable ? 'unlock' : 'lock',
      },
      refresh: {
        onClick: handleRefreshGameDialog,
        onContextMenu: gameReload,
        label: t('Refresh game'),
        icon: 'refresh',
        altLabel: t('Reload game'),
        altIcon: 'application',
      },
    }
    const toItem = ({ id, kind, withAlternate }: ControlButtonSlot): ControlItem => {
      const action = actions[id]
      if (kind === 'alternate' && action.onContextMenu) {
        // a separated alternate: its own button, badged like the popup it replaces
        return {
          onClick: action.onContextMenu,
          label: action.altLabel ?? action.label,
          icon: action.icon,
          badge: action.altIcon,
        }
      }
      // separated actions keep right click, but no longer pop up the alternate
      return withAlternate ? action : { ...action, altIcon: undefined }
    }
    /* eslint-disable react-hooks-js/refs -- handlers read propsRef in events only, not during render */
    return [...bar.pinned, ...bar.drawer].map((slot) => {
      const column = `${slot.id}:${slot.kind}`
      const item = toItem(slot)
      return (
        <ControlButton
          key={column}
          column={column}
          item={item}
          disabled={transition}
          activeLabel={activeColumn?.[0] === column ? activeColumn[1] : null}
          onLabel={handleLabel}
          onLabelEnd={handleLabelEnd}
        />
      )
    })
    /* eslint-enable react-hooks-js/refs */
  }, [
    bar,
    t,
    muted,
    editable,
    transition,
    activeColumn,
    handleLabel,
    handleLabelEnd,
    handleOpenDevTools,
    handleOpenWebviewDevTools,
    handleCapturePage,
    handleSetMuted,
    handleOpenCacheFolder,
    handleOpenScreenshotFolder,
    handleJustifyLayout,
    handleUnlockWebview,
    handleSetEditable,
    handleRefreshGameDialog,
  ])

  // transitionend bubbles: only the panel's own width transition ends the extend, not a
  // child's (e.g. a button hover)
  const handleTransitionEnd = (e: React.TransitionEvent<HTMLElement>) => {
    if (e.target === e.currentTarget) setTransition(false)
  }

  // Declarative rather than showContextMenu(): the imperative menu renders into the calling
  // realm's document.body, which is the main window even when the bar is portaled into the
  // isolated game window. ContextMenu uses the BlueprintProvider's portal container instead.
  const chevronMenu = (
    <Menu>
      <MenuItem
        icon="settings"
        text={t('Customize control bar')}
        onClick={() => {
          openSettingsPage({
            tabId: SETTINGS_TAB_DISPLAY,
            anchor: CONTROL_BAR_SETTINGS_ANCHOR,
          })
          // Settings live in the main window. This code runs in the main window's realm even
          // when the bar is portaled into the detached game window, so this raises the main
          // window, which may sit behind the game.
          remote.getCurrentWindow().focus()
        }}
      />
      <MenuDivider />
      <MenuItem icon="reset" text={t('Reset control bar')} onClick={resetControlLayout} />
    </Menu>
  )

  const hasDrawer = bar.drawer.length > 0
  // When the drawer empties the chevron goes away; collapse too, so a drawer that comes back
  // later starts closed. The cleanup runs with the previous hasDrawer before the next paint.
  useLayoutEffect(() => {
    if (!hasDrawer) return
    return () => setExtend(false)
  }, [hasDrawer])
  const width =
    (bar.pinned.length + (extend && hasDrawer ? bar.drawer.length : 0) + (hasDrawer ? 1 : 0)) *
    BUTTON_WIDTH

  return (
    <PoiControlTag tag="poi-control" $width={width} onTransitionEnd={handleTransitionEnd}>
      <PoiControlInner>{listItems}</PoiControlInner>
      {hasDrawer && (
        // Rendered only while open: an element content keeps a closed Popover (and its
        // ResizeObserver) mounted beside the bar from startup.
        <ContextMenu content={({ isOpen }) => (isOpen ? chevronMenu : undefined)}>
          <Button
            icon={extend ? 'chevron-left' : 'chevron-right'}
            onClick={() => {
              setExtend((e) => !e)
              setTransition(true)
              // toggling again inside the delay cancels the transition: transitioncancel fires
              // instead of transitionend (and React 18 has no handler for it), so also reset on a timer
              clearTimeout(extendTimeoutRef.current)
              extendTimeoutRef.current = window.setTimeout(
                () => setTransition(false),
                EXTEND_TRANSITION_MS,
              )
            }}
            minimal
          />
        </ContextMenu>
      )}
    </PoiControlTag>
  )
}
