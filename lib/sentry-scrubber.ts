import type { Breadcrumb, Event, Request, StackFrame, Stacktrace } from '@sentry/electron'

export const FILTERED = '[Filtered]'

const MAX_DEPTH = 10

const SENSITIVE_KEY_PATTERN =
  /^(?:api_?token|access_?token|refresh_?token|id_?token|auth_?token|session_?token|api_?key|apikey|authorization|proxy[-_]authorization|cookie|set[-_]cookie|password|passwd|secret|client_?secret|private_?key|x-api-key|x-auth-token|mcp_?token)$/i

const SENSITIVE_HEADER_PATTERN =
  /^(?:authorization|proxy-authorization|cookie|set-cookie|x-api-key|x-auth-token)$/i

const SENSITIVE_QUERY_PARAM_PATTERN =
  /^(?:api_?token|access_?token|refresh_?token|id_?token|auth_?token|session_?token|token|password|passwd|secret|auth|api_?key|apikey|key|st|sid|session|session_?id|cookie|code|redirect_?uri)$/i

const URL_KEY_PATTERN = /^(?:url|from|to|href|uri|redirect|referer|referrer|proxy|proxyRules)$/i

const HEADERS_KEY_PATTERN = /^(?:headers|request_headers|response_headers)$/i

const DMM_HOST_PATTERN = /(?:^|\.)dmm\.(?:com|co\.jp)$/i

const DMM_LOGIN_PATH_SEGMENT_PATTERN = /\/=\/[^?#\s'")]*/g

const EMBEDDED_URL_PATTERN = /\b(?:https?|socks[45]?|ftp):\/\/[^\s'"`<>()[\]{},]+/gi

const PROXY_CREDENTIALS_PATTERN =
  /((?:https?|socks[45]?|ftp):\/\/)([^\s/@'"`<>]+):([^\s/@'"`<>]*)@/gi

const API_TOKEN_KV_PATTERN =
  /((?:["']?api_token["']?\s*[:=]\s*["']?)|(?:\bapi_token%3D))([^&'"\s,}\])]+)/gi

const AUTH_SCHEME_PATTERN = /\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{4,}/gi

const WINDOWS_HOME_PATH_PATTERN = /([A-Za-z]:[\\/])(Users)([\\/])([^\\/\r\n'"`<>|]+)(?=[\\/]|$)/gi

const POSIX_HOME_PATH_PATTERN =
  /(^|[\s'"`([{:=,])(file:\/\/\/)?(\/(?:Users|home)\/)([^\\/\s'"`()[\]{}<>,;]+)/g

const BACKSLASH_HOME_PATH_PATTERN =
  /(^|[\s'"`([{:=,])(\\(?:Users|home)\\)([^\\/\s'"`()[\]{}<>,;]+)/gi

const WINDOWS_DRIVE_PREFIX_PATTERN = /^[A-Za-z]:[\\/]/

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const normalizeSlashes = (value: string): string => value.replace(/\\/g, '/')

const stripTrailingSlashes = (value: string): string => value.replace(/\/+$/, '')

const safeDecodeURIComponent = (value: string): string => {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

const prepareBasePaths = (basePaths?: readonly string[]): string[] => {
  if (!basePaths || basePaths.length === 0) {
    return []
  }

  return basePaths
    .filter((p): p is string => typeof p === 'string' && p.trim().length > 0)
    .map((p) => stripTrailingSlashes(normalizeSlashes(p.trim())))
    .filter((p) => p.length > 0)
    .sort((a, b) => b.length - a.length)
}

const stripBasePath = (
  normalizedTarget: string,
  normalizedBasePaths: readonly string[],
): string | null => {
  const isWindowsTarget = WINDOWS_DRIVE_PREFIX_PATTERN.test(normalizedTarget)

  for (const base of normalizedBasePaths) {
    const isWindowsBase = WINDOWS_DRIVE_PREFIX_PATTERN.test(base)
    const compareTarget =
      isWindowsTarget || isWindowsBase ? normalizedTarget.toLowerCase() : normalizedTarget
    const compareBase = isWindowsTarget || isWindowsBase ? base.toLowerCase() : base

    if (compareTarget === compareBase) {
      return ''
    }

    if (compareTarget.startsWith(`${compareBase}/`)) {
      return normalizedTarget.slice(base.length + 1)
    }
  }

  return null
}

const scrubOsHomeSegmentsInPath = (rawPath: string): string => {
  // Dedicated path strings can contain spaces in usernames (e.g. "John Doe"),
  // so match everything up to the next separator.
  let result = rawPath.replace(/([A-Za-z]:[\\/])(Users)([\\/])([^\\/]+)/gi, `$1$2$3${FILTERED}`)
  result = result.replace(/(file:\/\/\/)?(\/(?:Users|home)\/)([^\\/]+)/g, `$1$2${FILTERED}`)
  result = result.replace(/(^|\\)(Users|home)(\\)([^\\/]+)/gi, `$1$2$3${FILTERED}`)
  return result
}

const scrubOsHomeSegmentsInText = (text: string): string => {
  let result = text.replace(WINDOWS_HOME_PATH_PATTERN, `$1$2$3${FILTERED}`)
  result = result.replace(POSIX_HOME_PATH_PATTERN, `$1$2$3${FILTERED}`)
  result = result.replace(BACKSLASH_HOME_PATH_PATTERN, `$1$2${FILTERED}`)
  return result
}

const scrubBasePathsInText = (text: string, basePaths: readonly string[]): string => {
  if (basePaths.length === 0) {
    return text
  }

  let result = text
  for (const base of basePaths) {
    const escapedPosix = base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const escapedAnySep = escapedPosix.replace(/\//g, '[\\\\/]')
    const flags = WINDOWS_DRIVE_PREFIX_PATTERN.test(base) ? 'gi' : 'g'
    const pattern = new RegExp(`${escapedAnySep}[\\\\/]`, flags)
    result = result.replace(pattern, '')
  }

  return result
}

export const scrubUrl = (rawUrl: string): string => {
  if (typeof rawUrl !== 'string' || rawUrl.length === 0) {
    return rawUrl
  }

  // First redact embedded credentials even if the URL is malformed or has trailing tokens (e.g. ",direct://")
  const hadCredentials = PROXY_CREDENTIALS_PATTERN.test(rawUrl)
  PROXY_CREDENTIALS_PATTERN.lastIndex = 0
  let sanitized = rawUrl.replace(PROXY_CREDENTIALS_PATTERN, `$1${FILTERED}@`)

  try {
    const parsed = new URL(sanitized)

    const hasUnfilteredCredentials =
      (parsed.username.length > 0 && safeDecodeURIComponent(parsed.username) !== FILTERED) ||
      parsed.password.length > 0
    if (hasUnfilteredCredentials) {
      parsed.username = ''
      parsed.password = ''
      sanitized = parsed.toString().replace(/^([a-z][a-z0-9+.-]*:\/\/)/i, `$1${FILTERED}@`)
    }

    const hostname = parsed.hostname.toLowerCase()

    if (DMM_HOST_PATTERN.test(hostname)) {
      const cleanPath = parsed.pathname.replace(DMM_LOGIN_PATH_SEGMENT_PATTERN, '')
      const prefix =
        hadCredentials || hasUnfilteredCredentials
          ? `${parsed.protocol}//${FILTERED}@${parsed.host}`
          : `${parsed.protocol}//${parsed.host}`
      return `${prefix}${cleanPath}`
    }

    let queryChanged = false
    for (const key of Array.from(parsed.searchParams.keys())) {
      if (SENSITIVE_QUERY_PARAM_PATTERN.test(key)) {
        parsed.searchParams.set(key, FILTERED)
        queryChanged = true
      }
    }

    if (queryChanged) {
      const rebuilt = parsed.toString()
      // Keep [Filtered] readable rather than percent-encoded %5BFiltered%5D
      const decodedFiltered = rebuilt.replace(/%5BFiltered%5D/gi, FILTERED)
      if (
        (hadCredentials || hasUnfilteredCredentials) &&
        !decodedFiltered.includes(`${FILTERED}@`)
      ) {
        return decodedFiltered.replace(/^([a-z][a-z0-9+.-]*:\/\/)/i, `$1${FILTERED}@`)
      }
      return decodedFiltered
    }

    return sanitized
  } catch {
    // Fallback for malformed URLs: strip DMM query/fragment/redirect segments and sensitive params
    if (/https?:\/\/(?:[a-z0-9-]+\.)*dmm\.(?:com|co\.jp)/i.test(sanitized)) {
      sanitized = sanitized.replace(DMM_LOGIN_PATH_SEGMENT_PATTERN, '').replace(/[?#].*$/, '')
    } else {
      sanitized = sanitized.replace(API_TOKEN_KV_PATTERN, `$1${FILTERED}`)
    }
    return sanitized
  }
}

export const scrubPath = (rawPath: string, basePaths?: readonly string[]): string => {
  if (typeof rawPath !== 'string' || rawPath.length === 0) {
    return rawPath
  }

  if (rawPath.startsWith('app://')) {
    return scrubString(rawPath)
  }

  if (rawPath.startsWith('http://') || rawPath.startsWith('https://')) {
    return scrubUrl(rawPath)
  }

  const normalizedBases = prepareBasePaths(basePaths)

  let candidate = rawPath
  if (candidate.startsWith('file://')) {
    const withoutScheme = candidate.replace(/^file:\/\//i, '')
    const decoded = safeDecodeURIComponent(withoutScheme)
    // file:///C:/Users/... -> C:/Users/..., while file:///Users/... -> /Users/...
    candidate = /^\/[A-Za-z]:\//.test(decoded) ? decoded.slice(1) : decoded
  }

  const normalizedCandidate = normalizeSlashes(candidate)
  const stripped = stripBasePath(normalizedCandidate, normalizedBases)
  if (stripped !== null) {
    return stripped
  }

  return scrubOsHomeSegmentsInPath(rawPath)
}

export const scrubString = (input: string, basePaths?: readonly string[]): string => {
  if (typeof input !== 'string' || input.length === 0) {
    return input
  }

  const normalizedBases = prepareBasePaths(basePaths)

  let result = input.replace(EMBEDDED_URL_PATTERN, (match) => scrubUrl(match))
  result = result.replace(PROXY_CREDENTIALS_PATTERN, `$1${FILTERED}@`)
  result = result.replace(API_TOKEN_KV_PATTERN, `$1${FILTERED}`)
  result = result.replace(AUTH_SCHEME_PATTERN, `$1 ${FILTERED}`)
  result = scrubBasePathsInText(result, normalizedBases)
  result = scrubOsHomeSegmentsInText(result)

  return result
}

export const scrubHeaders = (
  headers: Record<string, unknown>,
  basePaths?: readonly string[],
): Record<string, unknown> => {
  const result: Record<string, unknown> = {}

  for (const [key, value] of Object.entries(headers)) {
    if (SENSITIVE_HEADER_PATTERN.test(key)) {
      result[key] = FILTERED
    } else if (typeof value === 'string') {
      result[key] = scrubString(value, basePaths)
    } else {
      result[key] = scrubValue(value, basePaths, 1, new WeakSet<object>())
    }
  }

  return result
}

const scrubQueryString = (query: string, basePaths?: readonly string[]): string => {
  if (query.length === 0) {
    return query
  }

  const hasLeadingQuestion = query.startsWith('?')
  const body = hasLeadingQuestion ? query.slice(1) : query

  const scrubbedParts = body.split('&').map((part) => {
    const eqIndex = part.indexOf('=')
    if (eqIndex === -1) {
      return scrubString(part, basePaths)
    }
    const key = part.slice(0, eqIndex)
    const decodedKey = safeDecodeURIComponent(key)
    if (SENSITIVE_QUERY_PARAM_PATTERN.test(decodedKey)) {
      return `${key}=${FILTERED}`
    }
    return `${key}=${scrubString(part.slice(eqIndex + 1), basePaths)}`
  })

  const joined = scrubbedParts.join('&')
  return hasLeadingQuestion ? `?${joined}` : joined
}

export const scrubValue = (
  value: unknown,
  basePaths?: readonly string[],
  depth = 0,
  ancestors: WeakSet<object> = new WeakSet<object>(),
): unknown => {
  if (typeof value === 'string') {
    return scrubString(value, basePaths)
  }

  if (value === null || typeof value !== 'object') {
    return value
  }

  if (depth >= MAX_DEPTH) {
    return FILTERED
  }

  if (ancestors.has(value)) {
    return '[Circular]'
  }

  ancestors.add(value)
  try {
    if (Array.isArray(value)) {
      return value.map((item) => scrubValue(item, basePaths, depth + 1, ancestors))
    }

    const result: Record<string, unknown> = {}
    for (const [key, entry] of Object.entries(value)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        result[key] = FILTERED
      } else if (HEADERS_KEY_PATTERN.test(key) && isRecord(entry)) {
        result[key] = scrubHeaders(entry, basePaths)
      } else if (URL_KEY_PATTERN.test(key) && typeof entry === 'string') {
        result[key] = scrubUrl(entry)
      } else if (key === 'query_string' && typeof entry === 'string') {
        result[key] = scrubQueryString(entry, basePaths)
      } else {
        result[key] = scrubValue(entry, basePaths, depth + 1, ancestors)
      }
    }
    return result
  } finally {
    ancestors.delete(value)
  }
}

const scrubStacktrace = (
  stacktrace: Stacktrace | undefined,
  basePaths?: readonly string[],
): void => {
  if (!stacktrace?.frames || !Array.isArray(stacktrace.frames)) {
    return
  }

  for (const frame of stacktrace.frames) {
    scrubStackFrame(frame, basePaths)
  }
}

const scrubStackFrame = (frame: StackFrame, basePaths?: readonly string[]): void => {
  if (!frame || typeof frame !== 'object') {
    return
  }

  if (typeof frame.filename === 'string') {
    frame.filename = scrubPath(frame.filename, basePaths)
  }

  if (typeof frame.abs_path === 'string') {
    frame.abs_path = scrubPath(frame.abs_path, basePaths)
  }
}

const scrubStringMap = (
  record: Record<string, unknown>,
  basePaths?: readonly string[],
  isHeaderMap = false,
): Record<string, string> => {
  const result: Record<string, string> = {}
  const keyPattern = isHeaderMap ? SENSITIVE_HEADER_PATTERN : SENSITIVE_KEY_PATTERN

  for (const [key, value] of Object.entries(record)) {
    if (keyPattern.test(key)) {
      result[key] = FILTERED
    } else if (typeof value === 'string') {
      result[key] = scrubString(value, basePaths)
    } else {
      result[key] = String(scrubValue(value, basePaths, 1, new WeakSet<object>()))
    }
  }

  return result
}

const scrubRequest = (request: Request, basePaths?: readonly string[]): Request => {
  const scrubbed: Request = { ...request }

  const isDmmRequest =
    typeof scrubbed.url === 'string' &&
    /https?:\/\/(?:[a-z0-9-]+\.)*dmm\.(?:com|co\.jp)/i.test(scrubbed.url)

  if (typeof scrubbed.url === 'string') {
    scrubbed.url = scrubUrl(scrubbed.url)
  }

  if (isDmmRequest) {
    delete scrubbed.query_string
  } else if (typeof scrubbed.query_string === 'string') {
    scrubbed.query_string = scrubQueryString(scrubbed.query_string, basePaths)
  } else if (isRecord(scrubbed.query_string)) {
    scrubbed.query_string = scrubStringMap(scrubbed.query_string, basePaths)
  } else if (Array.isArray(scrubbed.query_string)) {
    scrubbed.query_string = scrubbed.query_string.map(([k, v]): [string, string] => [
      k,
      SENSITIVE_QUERY_PARAM_PATTERN.test(k) ? FILTERED : scrubString(v, basePaths),
    ])
  }

  if (isRecord(scrubbed.headers)) {
    scrubbed.headers = scrubStringMap(scrubbed.headers, basePaths, true)
  }

  if (scrubbed.cookies !== undefined) {
    scrubbed.cookies = {}
  }

  if (scrubbed.data !== undefined) {
    scrubbed.data = scrubValue(scrubbed.data, basePaths)
  }

  return scrubbed
}

export const scrubBreadcrumb = (
  breadcrumb: Breadcrumb,
  basePaths?: readonly string[],
): Breadcrumb | null => {
  if (!breadcrumb || typeof breadcrumb !== 'object') {
    return breadcrumb
  }

  if (breadcrumb.category === 'console') {
    return null
  }

  try {
    const scrubbed: Breadcrumb = { ...breadcrumb }

    if (typeof scrubbed.message === 'string') {
      scrubbed.message = scrubString(scrubbed.message, basePaths)
    }

    if (isRecord(scrubbed.data)) {
      const scrubbedData = scrubValue(scrubbed.data, basePaths)
      if (isRecord(scrubbedData)) {
        scrubbed.data = scrubbedData
      }
    }

    return scrubbed
  } catch {
    return breadcrumb
  }
}

export const scrubEvent = (event: Event, basePaths?: readonly string[]): Event => {
  if (!event || typeof event !== 'object') {
    return event
  }

  try {
    if (event.user && typeof event.user === 'object') {
      const user = { ...event.user }
      delete user.ip_address
      for (const [key, value] of Object.entries(user)) {
        if (typeof value === 'string') {
          user[key] = scrubString(value, basePaths)
        }
      }
      event.user = user
    }

    if (typeof event.message === 'string') {
      event.message = scrubString(event.message, basePaths)
    }

    if (event.logentry && typeof event.logentry === 'object') {
      if (typeof event.logentry.message === 'string') {
        event.logentry.message = scrubString(event.logentry.message, basePaths)
      }
      if (Array.isArray(event.logentry.params)) {
        event.logentry.params = event.logentry.params.map((param) =>
          typeof param === 'string'
            ? scrubString(param, basePaths)
            : String(scrubValue(param, basePaths)),
        )
      }
    }

    if (event.exception?.values && Array.isArray(event.exception.values)) {
      for (const exc of event.exception.values) {
        if (typeof exc.value === 'string') {
          exc.value = scrubString(exc.value, basePaths)
        }
        scrubStacktrace(exc.stacktrace, basePaths)
      }
    }

    if (event.threads?.values && Array.isArray(event.threads.values)) {
      for (const thread of event.threads.values) {
        scrubStacktrace(thread.stacktrace, basePaths)
      }
    }

    if (isRecord(event.tags)) {
      const scrubbedTags: Record<
        string,
        string | number | boolean | bigint | symbol | null | undefined
      > = {}
      for (const [key, value] of Object.entries(event.tags)) {
        if (key === 'ip_address') {
          continue
        }
        if (SENSITIVE_KEY_PATTERN.test(key)) {
          scrubbedTags[key] = FILTERED
        } else if (typeof value === 'string') {
          scrubbedTags[key] = URL_KEY_PATTERN.test(key)
            ? scrubUrl(value)
            : scrubString(value, basePaths)
        } else {
          scrubbedTags[key] = value
        }
      }
      event.tags = scrubbedTags
    }

    if (isRecord(event.extra)) {
      const scrubbedExtra = scrubValue(event.extra, basePaths)
      if (isRecord(scrubbedExtra)) {
        event.extra = scrubbedExtra
      }
    }

    if (event.request && typeof event.request === 'object') {
      event.request = scrubRequest(event.request, basePaths)
    }

    if (Array.isArray(event.breadcrumbs)) {
      event.breadcrumbs = event.breadcrumbs
        .map((breadcrumb) => scrubBreadcrumb(breadcrumb, basePaths))
        .filter((breadcrumb): breadcrumb is Breadcrumb => breadcrumb !== null)
    }
  } catch {
    // Never drop a valid crash report if an unexpected event shape is encountered
  }

  return event
}
