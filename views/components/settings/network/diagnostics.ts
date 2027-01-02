import { redactProxyUri } from 'lib/proxy-uri'

export const DMM_KANCOLLE_URL = 'https://play.games.dmm.com/game/kancolle'
export const GOOGLE_CONNECTIVITY_URL = 'https://www.google.com/gen_204'
export const DIAGNOSTIC_TIMEOUT_MS = 15_000

export type DiagnosticTargetId = 'dmm' | 'google'

export interface DiagnosticTarget {
  id: DiagnosticTargetId
  labelKey: string
  url: string
}

export const DIAGNOSTIC_TARGETS: readonly DiagnosticTarget[] = [
  {
    id: 'dmm',
    labelKey: 'diagnostic-target-dmm',
    url: DMM_KANCOLLE_URL,
  },
  {
    id: 'google',
    labelKey: 'diagnostic-target-google',
    url: GOOGLE_CONNECTIVITY_URL,
  },
]

export type DiagnosticStatus = 'pass' | 'warn' | 'fail'

export interface TargetDiagnosticResult {
  id: DiagnosticTargetId
  labelKey: string
  url: string
  status: DiagnosticStatus
  proxyRoute: string
  latencyMs: number
  httpStatus?: number
  regionBlocked?: boolean
  errorMessage?: string
}

export interface ProxySummaryConfig {
  use: string
  allowDirectFallback: boolean
  httpHost?: string
  httpPort?: number
  socks5Host?: string
  socks5Port?: number
  pacAddr?: string
}

export const isDmmRegionBlockUrl = (url?: string | null): boolean =>
  typeof url === 'string' && url.toLowerCase().includes('not-available-in-your-region')

/**
 * Removes embedded URL credentials (`scheme://user:pass@`) and any configured
 * proxy secret values so credentials never appear in UI or copied diagnostics.
 */
export const sanitizeDiagnosticText = (text: string, secrets: readonly string[] = []): string => {
  let sanitized = redactProxyUri(text).replace(/(^|[\s;,])([^:@\s/]+:[^@\s/]+@)/g, '$1')
  for (const secret of secrets) {
    if (secret && secret.length > 0) {
      sanitized = sanitized.split(secret).join('[redacted]')
    }
  }
  return sanitized
}

export const formatProxyConfigSummary = (proxy: ProxySummaryConfig): string => {
  const modeLabel = proxy.allowDirectFallback
    ? 'direct fallback enabled'
    : 'strict (no direct fallback)'
  switch (proxy.use) {
    case 'http':
      return `HTTP ${proxy.httpHost || '127.0.0.1'}:${proxy.httpPort ?? 8118} (${modeLabel})`
    case 'socks5':
      return `SOCKS5 ${proxy.socks5Host || '127.0.0.1'}:${proxy.socks5Port ?? 1080} (${modeLabel})`
    case 'pac':
      return `PAC ${sanitizeDiagnosticText(proxy.pacAddr || '(empty)')}`
    default:
      return 'No proxy (DIRECT)'
  }
}

export interface RunTargetDiagnosticOptions {
  fetchImpl?: typeof fetch
  resolveProxy?: (url: string) => Promise<string>
  timeoutMs?: number
  now?: () => number
  signal?: AbortSignal
  secrets?: readonly string[]
}

export const resolveProxyRoute = async (
  url: string,
  resolver?: (url: string) => Promise<string>,
  secrets: readonly string[] = [],
): Promise<string> => {
  if (!resolver) {
    return 'unknown'
  }
  try {
    const raw = await resolver(url)
    const trimmed = typeof raw === 'string' ? raw.trim() : ''
    return trimmed ? sanitizeDiagnosticText(trimmed, secrets) : 'DIRECT'
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    return `resolve failed (${sanitizeDiagnosticText(message, secrets)})`
  }
}

export const runTargetDiagnostic = async (
  target: DiagnosticTarget,
  options: RunTargetDiagnosticOptions = {},
): Promise<TargetDiagnosticResult> => {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch
  const timeoutMs = options.timeoutMs ?? DIAGNOSTIC_TIMEOUT_MS
  const now = options.now ?? (() => performance.now())
  const secrets = options.secrets ?? []

  const proxyRoute = await resolveProxyRoute(target.url, options.resolveProxy, secrets)
  const controller = new AbortController()
  let timedOut = false

  const onParentAbort = () => controller.abort()
  options.signal?.addEventListener('abort', onParentAbort, { once: true })

  const timer = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, timeoutMs)

  const start = now()
  try {
    const resp = await fetchImpl(target.url, { signal: controller.signal })
    const latencyMs = Math.max(0, Math.round(now() - start))

    if (target.id === 'dmm') {
      if (isDmmRegionBlockUrl(resp.url)) {
        return {
          id: target.id,
          labelKey: target.labelKey,
          url: target.url,
          status: 'warn',
          proxyRoute,
          latencyMs,
          httpStatus: resp.status,
          regionBlocked: true,
        }
      }
      if (resp.status >= 200 && resp.status < 400) {
        return {
          id: target.id,
          labelKey: target.labelKey,
          url: target.url,
          status: 'pass',
          proxyRoute,
          latencyMs,
          httpStatus: resp.status,
        }
      }
      return {
        id: target.id,
        labelKey: target.labelKey,
        url: target.url,
        status: 'fail',
        proxyRoute,
        latencyMs,
        httpStatus: resp.status,
        errorMessage: `HTTP ${resp.status}`,
      }
    }

    // Google connectivity check expects HTTP 204
    if (resp.ok && resp.status === 204) {
      return {
        id: target.id,
        labelKey: target.labelKey,
        url: target.url,
        status: 'pass',
        proxyRoute,
        latencyMs,
        httpStatus: resp.status,
      }
    }
    return {
      id: target.id,
      labelKey: target.labelKey,
      url: target.url,
      status: 'fail',
      proxyRoute,
      latencyMs,
      httpStatus: resp.status,
      errorMessage: `HTTP ${resp.status}`,
    }
  } catch (err) {
    const latencyMs = Math.max(0, Math.round(now() - start))
    const rawMessage = timedOut
      ? 'network timeout'
      : err instanceof Error
        ? err.message
        : String(err)
    return {
      id: target.id,
      labelKey: target.labelKey,
      url: target.url,
      status: 'fail',
      proxyRoute,
      latencyMs,
      errorMessage: sanitizeDiagnosticText(rawMessage, secrets),
    }
  } finally {
    clearTimeout(timer)
    options.signal?.removeEventListener('abort', onParentAbort)
  }
}

export const formatDiagnosticsReport = (
  proxy: ProxySummaryConfig,
  results: readonly TargetDiagnosticResult[],
  secrets: readonly string[] = [],
  timestamp: string = new Date().toISOString(),
): string => {
  const lines: string[] = [
    'poi Network Diagnostics',
    `Timestamp: ${timestamp}`,
    `Configured Proxy: ${formatProxyConfigSummary(proxy)}`,
    '',
  ]

  for (const r of results) {
    const badge = r.status === 'pass' ? 'PASS' : r.status === 'warn' ? 'WARN' : 'FAIL'
    lines.push(`[${badge}] ${r.url}`)
    lines.push(`  Resolved Proxy: ${sanitizeDiagnosticText(r.proxyRoute, secrets)}`)
    lines.push(`  Response Time: ${r.latencyMs} ms`)
    if (r.httpStatus !== undefined) {
      lines.push(`  HTTP Status: ${r.httpStatus}`)
    }
    if (r.regionBlocked) {
      lines.push(
        '  Warning: Redirected to DMM region-restriction page (not-available-in-your-region)',
      )
    }
    if (r.errorMessage) {
      lines.push(`  Error: ${sanitizeDiagnosticText(r.errorMessage, secrets)}`)
    }
  }

  return lines.join('\n')
}
