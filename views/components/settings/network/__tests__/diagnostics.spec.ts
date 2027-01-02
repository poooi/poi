import { describe, expect, it, vi } from 'vitest'

import {
  DIAGNOSTIC_TARGETS,
  DMM_KANCOLLE_URL,
  formatDiagnosticsReport,
  GOOGLE_CONNECTIVITY_URL,
  isDmmRegionBlockUrl,
  runTargetDiagnostic,
  sanitizeDiagnosticText,
} from '../diagnostics'

const dmmTarget = DIAGNOSTIC_TARGETS[0]
const googleTarget = DIAGNOSTIC_TARGETS[1]

describe('network diagnostics', () => {
  it('detects DMM region-block URLs case-insensitively', () => {
    expect(
      isDmmRegionBlockUrl('https://www.dmm.com/netgame/foreign_error/not-available-in-your-region'),
    ).toBe(true)
    expect(
      isDmmRegionBlockUrl('https://play.games.dmm.com/Not-Available-In-Your-Region?foo=1'),
    ).toBe(true)
    expect(isDmmRegionBlockUrl(DMM_KANCOLLE_URL)).toBe(false)
    expect(isDmmRegionBlockUrl(undefined)).toBe(false)
  })

  it('reports pass for DMM HTTP 200 and Google HTTP 204 with resolved proxy and latency', async () => {
    let clock = 100
    const now = () => {
      clock += 42
      return clock
    }
    const resolveProxy = vi.fn(async () => 'PROXY 127.0.0.1:8118')
    const fetchImpl = vi.fn<typeof fetch>(async (input) => {
      if (input === DMM_KANCOLLE_URL) {
        const res = new Response('ok', { status: 200 })
        Object.defineProperty(res, 'url', { value: DMM_KANCOLLE_URL })
        return res
      }
      return new Response(null, { status: 204 })
    })

    const dmm = await runTargetDiagnostic(dmmTarget, { fetchImpl, resolveProxy, now })
    const google = await runTargetDiagnostic(googleTarget, { fetchImpl, resolveProxy, now })

    expect(dmm).toMatchObject({
      id: 'dmm',
      status: 'pass',
      proxyRoute: 'PROXY 127.0.0.1:8118',
      httpStatus: 200,
      latencyMs: 42,
    })
    expect(google).toMatchObject({
      id: 'google',
      status: 'pass',
      proxyRoute: 'PROXY 127.0.0.1:8118',
      httpStatus: 204,
      latencyMs: 42,
    })
    expect(resolveProxy).toHaveBeenCalledWith(DMM_KANCOLLE_URL)
    expect(resolveProxy).toHaveBeenCalledWith(GOOGLE_CONNECTIVITY_URL)
  })

  it('flags DMM redirect to not-available-in-your-region as warn with regionBlocked', async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => {
      const res = new Response('region blocked', { status: 200 })
      Object.defineProperty(res, 'url', {
        value: 'https://play.games.dmm.com/not-available-in-your-region',
      })
      return res
    })

    const result = await runTargetDiagnostic(dmmTarget, {
      fetchImpl,
      resolveProxy: async () => 'DIRECT',
    })

    expect(result.status).toBe('warn')
    expect(result.regionBlocked).toBe(true)
    expect(result.proxyRoute).toBe('DIRECT')
  })

  it('reports fail with HTTP status when Google returns non-204', async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => new Response(null, { status: 503 }))
    const result = await runTargetDiagnostic(googleTarget, {
      fetchImpl,
      resolveProxy: async () => 'PROXY 127.0.0.1:8118',
    })

    expect(result.status).toBe('fail')
    expect(result.httpStatus).toBe(503)
    expect(result.errorMessage).toBe('HTTP 503')
  })

  it('captures network errors and redacts configured proxy credentials', async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => {
      throw new Error('Failed to connect via http://teitoku:s3cr3tPass@127.0.0.1:8118')
    })

    const result = await runTargetDiagnostic(dmmTarget, {
      fetchImpl,
      resolveProxy: async () => 'PROXY 127.0.0.1:8118',
      secrets: ['teitoku', 's3cr3tPass'],
    })

    expect(result.status).toBe('fail')
    expect(result.errorMessage).not.toContain('teitoku')
    expect(result.errorMessage).not.toContain('s3cr3tPass')
    expect(result.errorMessage).toContain('http://127.0.0.1:8118')
  })

  it('omits HTTP proxy credentials from formatted diagnostic reports', () => {
    const report = formatDiagnosticsReport(
      {
        use: 'http',
        allowDirectFallback: false,
        httpHost: '127.0.0.1',
        httpPort: 8118,
      },
      [
        {
          id: 'dmm',
          labelKey: 'diagnostic-target-dmm',
          url: DMM_KANCOLLE_URL,
          status: 'fail',
          proxyRoute: 'PROXY 127.0.0.1:8118',
          latencyMs: 120,
          errorMessage: 'ERR_PROXY_CONNECTION_FAILED (teitoku:s3cr3tPass@127.0.0.1:8118)',
        },
      ],
      ['teitoku', 's3cr3tPass'],
      '2026-12-21T00:00:00.000Z',
    )

    expect(report).toContain('Configured Proxy: HTTP 127.0.0.1:8118 (strict (no direct fallback))')
    expect(report).toContain('Resolved Proxy: PROXY 127.0.0.1:8118')
    expect(report).toContain('Response Time: 120 ms')
    expect(report).not.toContain('teitoku')
    expect(report).not.toContain('s3cr3tPass')
  })

  it('sanitizes standalone credentials and explicit secrets', () => {
    expect(sanitizeDiagnosticText('http://alice:hunter2@proxy.local:8080', ['hunter2'])).toBe(
      'http://proxy.local:8080',
    )
    expect(sanitizeDiagnosticText('auth failed for hunter2', ['hunter2'])).toBe(
      'auth failed for [redacted]',
    )
  })
})
