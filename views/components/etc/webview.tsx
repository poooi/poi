import type {
  DidFailLoadEvent,
  DidNavigateEvent,
  DidRedirectNavigationEvent,
  WebviewTag,
  WebContents,
} from 'electron'
import type { CSSProperties } from 'react'

import { webContents } from '@electron/remote'
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  forwardRef,
  useImperativeHandle,
} from 'react'

import type { WebviewLoadError } from './webview-error-info'
import type { HandlerFields } from './webview-util'

import { useWebviewEventListener } from './webview-util'

type WebviewTagDOMAttrs = Partial<
  Pick<
    WebviewTag,
    | 'src'
    | 'nodeintegration'
    | 'nodeintegrationinsubframes'
    | 'plugins'
    | 'preload'
    | 'httpreferrer'
    | 'useragent'
    | 'disablewebsecurity'
    | 'partition'
    | 'allowpopups'
    | 'webpreferences'
    | 'enableblinkfeatures'
    | 'disableblinkfeatures'
  >
>

interface ExtraFields {
  className?: string
  webviewTagClassName?: string
  style?: CSSProperties
  zoomFactor?: number
  audioMuted?: boolean
  onResize?: (entries: ResizeObserverEntry[]) => void
  onLoadError?: (error: WebviewLoadError) => void
  onMainFrameNavigate?: (url: string) => void
}

type Props = WebviewTagDOMAttrs & HandlerFields & ExtraFields

export type ExtendedWebviewTag = WebviewTag & {
  getWebContents: () => WebContents
  isReady: () => boolean
  forceSyncZoom: () => void
}

const ElectronWebView = forwardRef<ExtendedWebviewTag | undefined, Props>(
  (
    {
      style,
      zoomFactor,
      audioMuted,
      onResize,
      onLoadError,
      onMainFrameNavigate,
      className,
      webviewTagClassName,
      src,
      nodeintegration,
      nodeintegrationinsubframes,
      plugins,
      preload,
      httpreferrer,
      useragent,
      disablewebsecurity,
      partition,
      allowpopups,
      webpreferences,
      enableblinkfeatures,
      disableblinkfeatures,
      ...props
    },
    ref,
  ) => {
    const [view, setView] = useState<WebviewTag>()
    const [isReady, setIsReady] = useState(false)

    // stable callback ref: an inline closure would get a new identity every
    // render, making React detach (null) and re-attach the ref each time
    const handleViewRef = useCallback((v: WebviewTag | null) => {
      setView(v ?? undefined)
    }, [])

    // Sync zoomFactor state
    // setZoomFactor throws on a non-positive factor, which a 0-width webview produces
    useEffect(() => {
      if (
        isReady &&
        zoomFactor != null &&
        zoomFactor > 0 &&
        view?.getZoomFactor &&
        view.getZoomFactor() !== zoomFactor
      ) {
        view.setZoomFactor(zoomFactor)
      }
    }, [isReady, view, view?.getZoomFactor, zoomFactor])

    // Sync audioMuted state
    useEffect(() => {
      if (
        isReady &&
        audioMuted != null &&
        view?.isAudioMuted &&
        view.isAudioMuted() !== audioMuted
      ) {
        view.setAudioMuted(audioMuted)
      }
    }, [isReady, view, view?.isAudioMuted, audioMuted])

    // call the latest onResize straight from the observer callback instead of
    // storing entries in state, which re-rendered this component every frame
    // during a resize
    const onResizeRef = useRef(onResize)
    // eslint-disable-next-line react-hooks-js/refs
    onResizeRef.current = onResize

    const observer = useMemo(
      () =>
        new ResizeObserver((entries) => {
          onResizeRef.current?.(entries)
        }),
      [],
    )

    // Enable Observer
    useEffect(() => {
      if (view) {
        observer.observe(view)
      }

      return () => {
        if (view) {
          observer.unobserve(view)
        }
      }
    }, [view, observer])

    // Error handling: report main-frame load failures (ignoring aborted navigations)
    useEffect(() => {
      if (!view || !onLoadError) {
        return
      }
      const callback = (e: DidFailLoadEvent) => {
        if (e.errorCode !== -3 && e.isMainFrame) {
          onLoadError({
            errorCode: e.errorCode,
            errorDescription: e.errorDescription,
            validatedURL: e.validatedURL,
          })
        }
      }
      view.addEventListener('did-fail-load', callback)
      return () => {
        view.removeEventListener('did-fail-load', callback)
      }
    }, [view, onLoadError])

    // Main-frame navigation tracking (e.g. for DMM region-block detection)
    useEffect(() => {
      if (!view || !onMainFrameNavigate) {
        return
      }
      const onNavigate = (e: DidNavigateEvent) => {
        onMainFrameNavigate(e.url)
      }
      const onRedirect = (e: DidRedirectNavigationEvent) => {
        if (e.isMainFrame) {
          onMainFrameNavigate(e.url)
        }
      }
      view.addEventListener('did-navigate', onNavigate)
      view.addEventListener('did-redirect-navigation', onRedirect)
      return () => {
        view.removeEventListener('did-navigate', onNavigate)
        view.removeEventListener('did-redirect-navigation', onRedirect)
      }
    }, [view, onMainFrameNavigate])

    // Set isReady state
    useEffect(() => {
      const cb = () => {
        setIsReady(false)
        setImmediate(() => setIsReady(true))
      }
      if (view) {
        view.addEventListener('load-commit', cb)
      }
      return () => {
        if (view) {
          view.removeEventListener('load-commit', cb)
        }
      }
    }, [view])

    // Custom event handlers
    useWebviewEventListener('load-commit', props, view)
    useWebviewEventListener('did-attach', props, view)
    useWebviewEventListener('did-finish-load', props, view)
    useWebviewEventListener('did-fail-load', props, view)
    useWebviewEventListener('did-frame-finish-load', props, view)
    useWebviewEventListener('did-start-loading', props, view)
    useWebviewEventListener('did-stop-loading', props, view)
    useWebviewEventListener('dom-ready', props, view)
    useWebviewEventListener('console-message', props, view)
    useWebviewEventListener('context-menu', props, view)
    useWebviewEventListener('devtools-open-url', props, view)
    useWebviewEventListener('devtools-opened', props, view)
    useWebviewEventListener('devtools-closed', props, view)
    useWebviewEventListener('devtools-focused', props, view)
    useWebviewEventListener('will-navigate', props, view)
    useWebviewEventListener('did-start-navigation', props, view)
    useWebviewEventListener('did-redirect-navigation', props, view)
    useWebviewEventListener('did-navigate', props, view)
    useWebviewEventListener('did-frame-navigate', props, view)
    useWebviewEventListener('did-navigate-in-page', props, view)
    useWebviewEventListener('close', props, view)
    useWebviewEventListener('render-process-gone', props, view)
    useWebviewEventListener('plugin-crashed', props, view)
    useWebviewEventListener('destroyed', props, view)
    useWebviewEventListener('page-title-updated', props, view)
    useWebviewEventListener('page-favicon-updated', props, view)
    useWebviewEventListener('enter-html-full-screen', props, view)
    useWebviewEventListener('leave-html-full-screen', props, view)
    useWebviewEventListener('media-started-playing', props, view)
    useWebviewEventListener('media-paused', props, view)
    useWebviewEventListener('found-in-page', props, view)
    useWebviewEventListener('did-change-theme-color', props, view)
    useWebviewEventListener('update-target-url', props, view)

    // Custom ref
    useImperativeHandle(ref, () => {
      if (!view) {
        return undefined
      }
      const viewToReturn = Object.assign(view, {
        getWebContents: () => {
          const id = view?.getWebContentsId()
          if (!id) {
            throw new Error('view not ready')
          }
          const wc = webContents.fromId(id)
          if (!wc) {
            throw new Error('view destroyed')
          }
          return wc
        },
        isReady: () => isReady,
        forceSyncZoom: () => {
          if (view && zoomFactor != null && zoomFactor > 0) {
            view.setZoomFactor(zoomFactor)
          }
        },
      }) satisfies ExtendedWebviewTag
      return viewToReturn
    }, [view, isReady, zoomFactor])

    return (
      <div style={style} className={className}>
        <webview
          className={webviewTagClassName}
          src={src}
          // @ts-expect-error wrong type definition
          nodeintegration={nodeintegration ? 'on' : undefined}
          nodeintegrationinsubframes={nodeintegrationinsubframes ? 'on' : undefined}
          // @ts-expect-error wrong type definition
          plugins={plugins ? 'on' : undefined}
          preload={preload}
          httpreferrer={httpreferrer}
          useragent={useragent}
          // @ts-expect-error wrong type definition
          disablewebsecurity={disablewebsecurity ? 'on' : undefined}
          partition={partition}
          // @ts-expect-error wrong type definition
          allowpopups={allowpopups ? 'on' : undefined}
          webpreferences={webpreferences}
          enableblinkfeatures={enableblinkfeatures}
          disableblinkfeatures={disableblinkfeatures}
          ref={handleViewRef}
        />
      </div>
    )
  },
)

ElectronWebView.displayName = 'ElectronWebView'

export default ElectronWebView
