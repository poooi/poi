import {
  DEFAULT_HTTP_PROXY_HOST,
  DEFAULT_HTTP_PROXY_PORT,
  DEFAULT_SOCKS5_PROXY_HOST,
  DEFAULT_SOCKS5_PROXY_PORT,
} from 'lib/proxy-uri'

export interface WebviewLoadError {
  errorCode: number
  errorDescription: string
  validatedURL: string
}

export interface ActiveProxyInfo {
  use?: string
  allowDirectFallback?: boolean
  httpHost?: string
  httpPort?: number
  socks5Host?: string
  socks5Port?: number
}

const CHROMIUM_ERROR_CAUSE_KEYS: Readonly<Record<number, string>> = {
  [-100]: 'webview-error-cause-100',
  [-101]: 'webview-error-cause-100',
  [-102]: 'webview-error-cause-102',
  [-105]: 'webview-error-cause-105',
  [-106]: 'webview-error-cause-106',
  [-108]: 'webview-error-cause-108',
  [-111]: 'webview-error-cause-130',
  [-118]: 'webview-error-cause-118',
  [-120]: 'webview-error-cause-130',
  [-121]: 'webview-error-cause-130',
  [-130]: 'webview-error-cause-130',
}

export const getWebviewErrorCauseKey = (errorCode: number): string =>
  CHROMIUM_ERROR_CAUSE_KEYS[errorCode] ?? 'webview-error-cause-generic'

export const isDmmRegionBlockUrl = (url?: string | null): boolean =>
  typeof url === 'string' && url.toLowerCase().includes('not-available-in-your-region')

export const formatActiveProxyLabel = (
  proxy: ActiveProxyInfo,
  t: (key: string, options?: Record<string, unknown>) => string,
): string => {
  const modeSuffix = proxy.allowDirectFallback
    ? t('webview-proxy-mode-fallback')
    : t('webview-proxy-mode-strict')

  switch (proxy.use) {
    case 'http': {
      const host = proxy.httpHost || DEFAULT_HTTP_PROXY_HOST
      const port = proxy.httpPort ?? DEFAULT_HTTP_PROXY_PORT
      return `HTTP (${host}:${port}, ${modeSuffix})`
    }
    case 'socks5': {
      const host = proxy.socks5Host || DEFAULT_SOCKS5_PROXY_HOST
      const port = proxy.socks5Port ?? DEFAULT_SOCKS5_PROXY_PORT
      return `SOCKS5 (${host}:${port}, ${modeSuffix})`
    }
    case 'pac':
      return t('webview-proxy-mode-pac')
    default:
      return t('webview-proxy-mode-direct')
  }
}
