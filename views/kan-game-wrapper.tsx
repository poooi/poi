import type * as Utils from 'lib/utils'
import type { ResizableAreaHandle, SizeState } from 'react-resizable-area'
import type { Dispatch, AnyAction } from 'redux'
import type { ButtonData } from 'views/components/etc/modal'
import type { ExtendedWebviewTag } from 'views/components/etc/webview'
import type { WebviewLoadError } from 'views/components/etc/webview-error-info'
import type { RootState } from 'views/redux/reducer-factory'

import * as remote from '@electron/remote'
import classnames from 'classnames'
import { createHash } from 'crypto'
import { createCACertVerifier } from 'lib/ca-cert'
import { get, memoize } from 'lodash'
import React, { Component, createRef } from 'react'
import { connect } from 'react-redux'
import { ResizableArea } from 'react-resizable-area'
import { styled } from 'styled-components'
import { CustomTag } from 'views/components/etc/custom-tag'
import { Markdown as ReactMarkdown } from 'views/components/etc/markdown'
import ElectronWebView from 'views/components/etc/webview'
import { isDmmRegionBlockUrl } from 'views/components/etc/webview-error-info'
import {
  DmmRegionBlockBanner,
  WebviewRecoveryOverlay,
} from 'views/components/etc/webview-recovery-overlay'
import { openSettingsPage, SETTINGS_TAB_NETWORK } from 'views/components/settings/navigation'
import { getStore } from 'views/create-store'
import i18next from 'views/env-parts/i18next'
import { toggleModal } from 'views/env-parts/modal'
import {
  createLayoutUpdateAction,
  createLayoutWebviewUpdateWebviewRefAction,
} from 'views/redux/actions/layout'
import { getRealSize, getYOffset } from 'views/services/utils'
import { fileUrl } from 'views/utils/tools'

import type { ConfigInstance } from './env'

import { PoiAlert } from './components/info/alert'
import { PoiControl } from './components/info/control'
import { PoiMapReminder } from './components/info/map-reminder'
import { PoiToast } from './components/info/toast'
import { ipc } from './env'

const config: ConfigInstance = remote.require('./lib/config')
const { error }: typeof Utils = remote.require('./lib/utils')
const poiControlHeight = 30
const preloadUrl = fileUrl(require.resolve('assets/js/webview-preload'))

const verifyCACert = createCACertVerifier({
  getCAPath: () => config.get('poi.network.customCertificateAuthority', ''),
  onError: (message, e) => error(message, e),
})

// the user agent is static per session; reading it via @electron/remote is a
// synchronous IPC round-trip, so do it once instead of on every render
const getUserAgent = memoize((bypassGoogleRestriction: boolean) =>
  remote
    .getCurrentWebContents()
    .userAgent.replace(/Electron[^ ]* /, '')
    .replace(/poi[^ ]* /, '')
    .replace(bypassGoogleRestriction ? /Chrome[^ ]* / : '', ''),
)

const PoiInfo = styled(CustomTag)`
  flex: 0 0 ${poiControlHeight}px;
  transform-origin: 0 0;
  align-items: stretch;
  display: flex;
`

const KanGame = styled(CustomTag)`
  display: flex;
  flex-direction: column;
  margin-left: auto;
  margin-right: auto;
  overflow: hidden;
  width: 100%;

  .bp6-toast-container {
    overflow: hidden !important;
  }
`

const KanGameWebview = styled(ElectronWebView)`
  width: 100%;
  padding-top: 60%;
  position: relative;

  webview {
    height: 100%;
    left: 0;
    position: absolute;
    top: 0;
    width: 100%;
  }
`

interface AreaSize {
  px: number
  percent: number
}

interface KanGameWrapperOwnProps {
  windowMode?: boolean
}

interface KanGameWrapperStateProps {
  configWebviewWidth: number
  actualWindowWidth: number
  zoomLevel: number
  isHorizontal: boolean
  muted: boolean
  useFixedResolution: boolean
  horizontalRatio: number
  verticalRatio: number
  editable: boolean
  windowSize: { width: number; height: number }
  overlayPanel: boolean
  bypassGoogleRestriction: boolean
  homepage: string
}

interface KanGameWrapperDispatchProps {
  dispatch: Dispatch<AnyAction>
}

type KanGameWrapperProps = KanGameWrapperOwnProps &
  KanGameWrapperStateProps &
  KanGameWrapperDispatchProps

interface KanGameWrapperState {
  url: string
  key: number
  loadError: WebviewLoadError | null
  regionBlocked: boolean
  regionBannerDismissed: boolean
}

class KanGameWrapperInner extends Component<KanGameWrapperProps, KanGameWrapperState> {
  webview = createRef<ExtendedWebviewTag>()

  state: KanGameWrapperState = {
    url: this.props.homepage,
    key: 0,
    loadError: null,
    regionBlocked: false,
    regionBannerDismissed: false,
  }

  resizableArea: ResizableAreaHandle | null = null
  resizableAreaWidth: AreaSize = { px: 0, percent: 0 }
  resizableAreaHeight: AreaSize = { px: 0, percent: 0 }
  enableAudioMutePolyfill = false
  poiMain: Element | null = null

  setResizableAreaRef = (r: ResizableAreaHandle | null) => {
    this.resizableArea = r
  }

  // <poi-main> is a static mount point; cache it (retrying while unresolved)
  // instead of querying the DOM on every render
  getPoiMain = () => {
    this.poiMain ??= document.querySelector('poi-main')
    return this.poiMain ?? undefined
  }

  alignWebview = () => {
    try {
      this.webview.current?.executeJavaScript('window.align()')
    } catch (_) {
      return
    }
  }

  setRatio = ({ width, height }: SizeState) => {
    if (this.props.isHorizontal) {
      config.set('poi.webview.ratio.horizontal', width.percent ?? 0)
    } else {
      config.set('poi.webview.ratio.vertical', height.percent ?? 0)
    }
  }

  handleResize = (entries: ResizeObserverEntry[]) => {
    entries.forEach((entry) => {
      const { width, height } = entry.contentRect
      if (
        width !== getStore('layout.webview.width') ||
        height !== getStore('layout.webview.height')
      ) {
        this.props.dispatch(createLayoutUpdateAction({ webview: { width, height } }))
        this.setProperWindowSize(width, height)
        ipc.register('WebView', {
          width,
        })
        this.alignWebview()
      }
    })
  }

  handleCertError = (
    _event: unknown,
    url: string,
    certError: string,
    certificate: { data: string | Buffer; issuerName: string },
    _callback: unknown,
  ) => {
    const isSignedByCA = verifyCACert.verify(certificate.data, url, certError)
    if (isSignedByCA) {
      return
    }

    const trusted: string[] = config.get('poi.misc.trustedCerts', []) ?? []
    const untrusted: string[] = config.get('poi.misc.untrustedCerts', []) ?? []
    const hash = createHash('sha256').update(certificate.data).digest('base64')
    if (!trusted.includes(hash) && !untrusted.includes(hash)) {
      const title = i18next.t('others:Certificate error')
      const content = (
        <ReactMarkdown
          source={i18next.t('others:cert_error_markdown', {
            name: certificate.issuerName,
            url: url,
            value: hash,
          })}
        />
      )
      const footer: ButtonData[] = [
        {
          name: i18next.t('others:Ignore'),
          func: () => this.setUntrustedCerts(hash),
          style: 'warning',
        },
        {
          name: i18next.t('others:Trust'),
          func: () => this.setTrustedCerts(hash),
          style: 'warning',
        },
      ]
      toggleModal(title, content, footer)
    }
  }

  setTrustedCerts = (hash: string) => {
    const trusted: string[] = config.get('poi.misc.trustedCerts', []) ?? []
    const newTrusted = [...trusted, hash]
    config.set('poi.misc.trustedCerts', newTrusted)
    this.webview.current?.reload()
  }

  setUntrustedCerts = (hash: string) => {
    const untrusted: string[] = config.get('poi.misc.untrustedCerts', []) ?? []
    const newUntrusted = [...untrusted, hash]
    config.set('poi.misc.untrustedCerts', newUntrusted)
  }

  setProperWindowSize = (webviewWidth: number, webviewHeight: number) => {
    const current = remote.getCurrentWindow()
    if (!config.get('poi.layout.overlay', false) && !config.get('poi.layout.isolate', false)) {
      current.setMinimumSize(getRealSize(webviewWidth), getRealSize(webviewHeight + getYOffset()))
      if (current.isMaximized() || current.isFullScreen()) {
        return
      }
      const layout = config.get('poi.layout.mode', 'horizontal')
      const realWidth = getRealSize(webviewWidth)
      const realHeight = getRealSize(webviewHeight + getYOffset())
      if (layout === 'vertical' && realWidth > getRealSize(window.innerWidth)) {
        const [_, height] = current.getContentSize()
        current.setContentSize(realWidth, height)
      }

      if (layout !== 'vertical' && realHeight > getRealSize(getStore('layout.window.height'))) {
        const [width, _] = current.getContentSize()
        current.setContentSize(width, realHeight)
      }
    } else {
      current.setMinimumSize(1, 1)
    }
  }

  handleWebviewDestroyed = () => {
    console.warn('Webview crashed. reloading')
    const url = this.webview.current?.src ?? ''
    const key = this.state.key + 1
    this.handleWebviewUnmount()
    this.setState({
      url,
      key,
      loadError: null,
      regionBlocked: false,
      regionBannerDismissed: false,
    })
  }

  handleWebviewLoadError = (loadError: WebviewLoadError) => {
    this.setState({ loadError })
  }

  handleDidStartLoading = () => {
    if (this.state.loadError !== null) {
      this.setState({ loadError: null })
    }
  }

  handleDidFinishLoad = () => {
    const currentUrl = this.webview.current?.getURL?.()
    const regionBlocked = isDmmRegionBlockUrl(currentUrl)
    if (this.state.loadError !== null || regionBlocked !== this.state.regionBlocked) {
      this.setState({
        loadError: null,
        regionBlocked,
        regionBannerDismissed: regionBlocked ? this.state.regionBannerDismissed : false,
      })
    }
  }

  handleMainFrameNavigate = (url: string) => {
    const regionBlocked = isDmmRegionBlockUrl(url)
    if (regionBlocked) {
      this.setState({ regionBlocked: true, regionBannerDismissed: false })
    } else if (this.state.regionBlocked) {
      this.setState({ regionBlocked: false, regionBannerDismissed: false })
    }
  }

  handleRetryLoad = () => {
    const view = this.webview.current
    const failedUrl = this.state.loadError?.validatedURL
    this.setState({ loadError: null })
    if (!view) return
    if (failedUrl && /^https?:\/\//i.test(failedUrl)) {
      void view.loadURL(failedUrl)
    } else {
      view.reload()
    }
  }

  handleClearCacheAndReload = async () => {
    const view = this.webview.current
    const failedUrl = this.state.loadError?.validatedURL
    await remote.getCurrentWebContents().session.clearCache()
    this.setState({ loadError: null })
    if (!view) return
    const currentUrl = view.getURL?.() ?? ''
    if (
      failedUrl &&
      /^https?:\/\//i.test(failedUrl) &&
      (currentUrl === '' || currentUrl === 'about:blank')
    ) {
      void view.loadURL(failedUrl)
    } else {
      view.reloadIgnoringCache()
    }
  }

  handleOpenNetworkSettings = () => {
    openSettingsPage({ tabId: SETTINGS_TAB_NETWORK })
  }

  handleDismissRegionBanner = () => {
    this.setState({ regionBannerDismissed: true })
  }

  handleWebviewMount = () => {
    this.props.dispatch(
      createLayoutWebviewUpdateWebviewRefAction({ ref: this.webview.current, ts: Date.now() }),
    )
    this.setProperWindowSize(
      Number.isNaN(getStore('layout.webview.width')) ? 1200 : getStore('layout.webview.width'),
      Number.isNaN(getStore('layout.webview.height')) ? 720 : getStore('layout.webview.height'),
    )
    this.webview.current?.getWebContents().addListener('certificate-error', this.handleCertError)
  }

  handleWebviewUnmount = () => {
    this.props.dispatch(createLayoutWebviewUpdateWebviewRefAction({ ref: null, ts: Date.now() }))
  }

  handleDidFrameFinishLoad = () => {
    this.enableAudioMutePolyfill = true
  }

  handleWebviewMediaStartedPlaying = () => {
    if (this.props.muted && this.enableAudioMutePolyfill) {
      this.enableAudioMutePolyfill = false
      this.webview.current?.setAudioMuted(false)
      setImmediate(() => {
        this.webview.current?.setAudioMuted(true)
      })
    }
  }

  componentWillUnmount = () => {
    this.handleWebviewUnmount()
  }

  componentDidUpdate = (_prevProps: KanGameWrapperProps, prevState: KanGameWrapperState) => {
    if (prevState.key === this.state.key) {
      if (!this.props.windowMode) {
        this.resizableArea?.setSize({
          width: this.resizableAreaWidth,
          height: this.resizableAreaHeight,
        })
      }
    }
  }

  render() {
    const {
      configWebviewWidth,
      actualWindowWidth,
      zoomLevel,
      isHorizontal,
      muted,
      useFixedResolution,
      horizontalRatio,
      verticalRatio,
      editable,
      windowSize,
      overlayPanel,
      windowMode,
      bypassGoogleRestriction,
    } = this.props
    const getZoomedSize = (value: number) => Math.round(value / zoomLevel)
    const webviewZoomFactor = Math.round((actualWindowWidth * zoomLevel) / 0.012) / 100000
    const ua = getUserAgent(bypassGoogleRestriction)
    // `contextIsolation` makes the page's main world enforce standard web security, which
    // would block the `file://` cache-asset swap (resource-hack) and the cross-origin game
    // iframe traversal (capture). The pre-isolation node-integrated world ran relaxed, so
    // `disablewebsecurity` keeps that parity; `contextIsolation` still isolates the
    // preload's Node/`@electron/remote` from the untrusted game page.
    const webview = (
      <KanGameWebview
        webviewTagClassName="kancolle-webview"
        src={this.state.url}
        key={this.state.key}
        ref={this.webview}
        allowpopups
        nodeintegrationinsubframes
        disablewebsecurity
        webpreferences="allowRunningInsecureContent=no, backgroundThrottling=no, contextIsolation=yes, sandbox=no, nodeIntegrationInSubFrames=yes"
        preload={preloadUrl}
        audioMuted={muted}
        useragent={ua}
        zoomFactor={webviewZoomFactor}
        onDidAttach={this.handleWebviewMount}
        onDestroyed={this.handleWebviewDestroyed}
        onDidStartLoading={this.handleDidStartLoading}
        onDidFinishLoad={this.handleDidFinishLoad}
        onLoadError={this.handleWebviewLoadError}
        onMainFrameNavigate={this.handleMainFrameNavigate}
        onDidFrameFinishLoad={this.handleDidFrameFinishLoad}
        onMediaStartedPlaying={this.handleWebviewMediaStartedPlaying}
        onResize={this.handleResize}
      />
    )
    const overlays = (
      <>
        {this.state.regionBlocked && !this.state.regionBannerDismissed && !this.state.loadError && (
          <DmmRegionBlockBanner
            onOpenNetworkSettings={this.handleOpenNetworkSettings}
            onDismiss={this.handleDismissRegionBanner}
          />
        )}
        {this.state.loadError && (
          <WebviewRecoveryOverlay
            error={this.state.loadError}
            onRetry={this.handleRetryLoad}
            onClearCacheAndReload={this.handleClearCacheAndReload}
            onOpenNetworkSettings={this.handleOpenNetworkSettings}
          />
        )}
      </>
    )

    if (windowMode) {
      return (
        <KanGame tag="kan-game">
          <div id="webview-wrapper" className="webview-wrapper">
            {webview}
            {overlays}
            <PoiToast />
          </div>
          <PoiInfo tag="poi-info">
            <PoiControl />
            <PoiAlert />
            <PoiMapReminder />
          </PoiInfo>
        </KanGame>
      )
    } else {
      const { width: windowWidth, height: windowHeight } = windowSize
      let webviewWidth = getZoomedSize(configWebviewWidth)
      let webviewHeight = getZoomedSize(configWebviewWidth * 0.6)
      if (!useFixedResolution && !overlayPanel) {
        if (isHorizontal) {
          webviewWidth = Math.floor((windowWidth * horizontalRatio) / 100)
          webviewHeight = Math.floor(webviewWidth * 0.6)
        } else {
          webviewHeight = Math.floor((windowHeight * verticalRatio) / 100)
          webviewWidth = Math.floor(webviewHeight / 0.6)
        }
      }

      const defaultWidth: AreaSize = useFixedResolution
        ? {
            px: getZoomedSize(1200),
            percent: 0,
          }
        : overlayPanel
          ? {
              px: 0,
              percent: 100,
            }
          : isHorizontal
            ? {
                px: 0,
                percent: ((windowHeight - poiControlHeight) * 500) / (windowWidth * 3),
              }
            : {
                px: windowWidth,
                percent: 0,
              }
      const defaultHeight: AreaSize = useFixedResolution
        ? {
            px: getZoomedSize(720) + poiControlHeight,
            percent: 0,
          }
        : overlayPanel
          ? {
              px: 0,
              percent: 100,
            }
          : isHorizontal
            ? {
                px: windowHeight,
                percent: 0,
              }
            : {
                px: poiControlHeight,
                percent: (windowWidth * 60) / windowHeight,
              }
      this.resizableAreaWidth = useFixedResolution
        ? {
            px: webviewWidth,
            percent: 0,
          }
        : overlayPanel
          ? {
              px: 0,
              percent: 100,
            }
          : isHorizontal
            ? {
                px: 0,
                percent: horizontalRatio,
              }
            : {
                px: 0,
                percent: 100,
              }
      this.resizableAreaHeight = useFixedResolution
        ? {
            px: webviewHeight + poiControlHeight,
            percent: 0,
          }
        : overlayPanel
          ? {
              px: 0,
              percent: 100,
            }
          : isHorizontal
            ? {
                px: 0,
                percent: 100,
              }
            : {
                px: poiControlHeight,
                percent: verticalRatio,
              }
      const disableWidth = !editable || useFixedResolution || overlayPanel || !isHorizontal
      const disableHeight = !editable || useFixedResolution || overlayPanel || isHorizontal

      return (
        <ResizableArea
          className={classnames('webview-resizable-area', {
            'width-resize': !disableWidth,
            'height-resize': !disableHeight,
          })}
          minimumWidth={!isHorizontal ? { px: 0, percent: 100 } : { px: 0, percent: 0 }}
          defaultWidth={defaultWidth}
          initWidth={this.resizableAreaWidth}
          minimumHeight={
            isHorizontal ? { px: 0, percent: 100 } : { px: poiControlHeight, percent: 0 }
          }
          defaultHeight={defaultHeight}
          initHeight={this.resizableAreaHeight}
          parentContainer={this.getPoiMain()}
          disable={{
            width: disableWidth,
            height: disableHeight,
          }}
          onResized={this.setRatio}
          ref={this.setResizableAreaRef}
        >
          <KanGame tag="kan-game">
            <div
              id="webview-wrapper"
              className="webview-wrapper"
              style={{
                width: overlayPanel ? '100%' : webviewWidth,
              }}
            >
              {webview}
              {overlays}
              <PoiToast />
            </div>
            <PoiInfo tag="poi-info">
              <PoiControl />
              <PoiAlert />
              <PoiMapReminder />
            </PoiInfo>
          </KanGame>
        </ResizableArea>
      )
    }
  }
}

export const KanGameWrapper = connect((state: RootState) => ({
  configWebviewWidth: get(state, 'config.poi.webview.width', 1200),
  actualWindowWidth: get(state, 'layout.webview.width', 1200),
  zoomLevel: get(state, 'config.poi.appearance.zoom', 1),
  isHorizontal: get(state, 'config.poi.layout.mode', 'horizontal') === 'horizontal',
  muted: get(state, 'config.poi.content.muted', false),
  useFixedResolution: get(state, 'config.poi.webview.useFixedResolution', true),
  horizontalRatio: get(state, 'config.poi.webview.ratio.horizontal', 60),
  verticalRatio: get(state, 'config.poi.webview.ratio.vertical', 50),
  editable: get(state, 'config.poi.layout.editable', false),
  windowSize: get(state, 'layout.window', { width: window.innerWidth, height: window.innerHeight }),
  overlayPanel: get(state, 'config.poi.layout.overlay', false),
  bypassGoogleRestriction: get(state, 'config.poi.misc.bypassgooglerestriction', false),
  homepage: get(state, 'config.poi.misc.homepage', 'https://play.games.dmm.com/game/kancolle'),
}))(KanGameWrapperInner)
