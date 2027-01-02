import { describe, expect, it } from 'vitest'

import {
  formatActiveProxyLabel,
  getWebviewErrorCauseKey,
  isDmmRegionBlockUrl,
} from '../webview-error-info'

describe('webview-error-info', () => {
  it('maps documented Chromium error codes to localized cause keys', () => {
    expect(getWebviewErrorCauseKey(-100)).toBe('webview-error-cause-100')
    expect(getWebviewErrorCauseKey(-105)).toBe('webview-error-cause-105')
    expect(getWebviewErrorCauseKey(-106)).toBe('webview-error-cause-106')
    expect(getWebviewErrorCauseKey(-108)).toBe('webview-error-cause-108')
    expect(getWebviewErrorCauseKey(-118)).toBe('webview-error-cause-118')
    expect(getWebviewErrorCauseKey(-130)).toBe('webview-error-cause-130')
    expect(getWebviewErrorCauseKey(-999)).toBe('webview-error-cause-generic')
  })

  it('detects DMM region-block URLs', () => {
    expect(isDmmRegionBlockUrl('https://play.games.dmm.com/not-available-in-your-region')).toBe(
      true,
    )
    expect(isDmmRegionBlockUrl('https://play.games.dmm.com/game/kancolle')).toBe(false)
    expect(isDmmRegionBlockUrl(null)).toBe(false)
  })

  it('formats active proxy mode without any credentials', () => {
    const t = (key: string) => key

    expect(
      formatActiveProxyLabel(
        { use: 'http', allowDirectFallback: false, httpHost: '127.0.0.1', httpPort: 8118 },
        t,
      ),
    ).toBe('HTTP (127.0.0.1:8118, webview-proxy-mode-strict)')

    expect(
      formatActiveProxyLabel(
        { use: 'socks5', allowDirectFallback: true, socks5Host: '127.0.0.1', socks5Port: 1080 },
        t,
      ),
    ).toBe('SOCKS5 (127.0.0.1:1080, webview-proxy-mode-fallback)')

    expect(formatActiveProxyLabel({ use: 'pac' }, t)).toBe('webview-proxy-mode-pac')
    expect(formatActiveProxyLabel({ use: 'none' }, t)).toBe('webview-proxy-mode-direct')
  })
})
