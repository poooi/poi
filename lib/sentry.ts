import type { Breadcrumb, Event as SentryEvent } from '@sentry/electron'

import * as Sentry from '@sentry/electron'
import { each, get, isString, split, takeRight } from 'lodash'
import path from 'path'

export type ProxyMode = 'none' | 'http' | 'socks5' | 'pac' | 'unknown'
export type PackagingType = 'asar' | 'dev' | 'unpacked'
export type EventOrigin = 'plugin' | 'core'
export type PluginLifecycleAction = 'load' | 'enable' | 'disable' | 'install' | 'uninstall'

const PLUGIN_FRAME = /[\\/]node_modules[\\/]((?:@[^\\/]+[\\/])?poi-plugin-[^\\/]+)[\\/]/

/**
 * Finds the plugin nearest to where the error was thrown. Plugins run inside poi's response
 * dispatch, so without this their unrelated errors share poi's frames and land in one issue.
 */
export const findPluginName = (event: Pick<Sentry.Event, 'exception'>): string | undefined => {
  const frames = (event.exception?.values ?? []).flatMap((value) => value.stacktrace?.frames ?? [])
  for (const { filename } of frames.toReversed()) {
    const name = filename && PLUGIN_FRAME.exec(filename)?.[1]
    if (name) {
      return name.replace('\\', '/')
    }
  }
}

export interface SentryConfigLike {
  get(configPath: 'poi.misc.exceptionReporting', fallback?: boolean): boolean | undefined
  get(configPath: 'proxy.use', fallback?: string): string | undefined
}

export interface EarlyErrorEntry {
  type: 'error' | 'unhandledrejection'
  error: unknown
}

export interface EarlyErrorWindow {
  __poiEarlyErrors?: EarlyErrorEntry[]
}

export interface SentryPluginSummary {
  id: string
  version: string
  enabled: boolean
  state?: string
}

export interface InitOptions {
  build: string
  paths: string[]
  config?: SentryConfigLike
  safeMode?: boolean
  arch?: string
  isDevVersion?: boolean
  packaging?: PackagingType
}

const IGNORED_BREADCRUMB_CATEGORIES = new Set([
  'console',
  'window.focus',
  'window.blur',
  'app.browser-window-focus',
  'app.browser-window-blur',
])

const IGNORED_BREADCRUMB_MESSAGES = new Set([
  'window.focus',
  'window.blur',
  'app.browser-window-focus',
  'app.browser-window-blur',
])

const PLUGIN_FRAME_PATTERNS = [
  /(?:^|\/)plugins(?:-extra)?\/node_modules\/((?:@[^/]+\/)?[^/]+)(?:\/|$)/,
  /(?:^|\/)node_modules\/((?:@[^/]+\/)?poi-plugin-[^/]+)(?:\/|$)/,
]

let activeConfig: SentryConfigLike | undefined

export const normalizeProxyMode = (value: unknown): ProxyMode => {
  if (typeof value !== 'string' || value.length === 0) {
    return 'none'
  }
  const normalized = value.toLowerCase()
  if (
    normalized === 'none' ||
    normalized === 'http' ||
    normalized === 'socks5' ||
    normalized === 'pac'
  ) {
    return normalized
  }
  return 'unknown'
}

export const resolvePackaging = ({
  root,
  isDevVersion,
}: {
  root?: string
  isDevVersion?: boolean
}): PackagingType => {
  if (root?.endsWith('.asar')) {
    return 'asar'
  }
  if (isDevVersion) {
    return 'dev'
  }
  return 'unpacked'
}

const stripFileScheme = (url: string): string => {
  if (!url.startsWith('file://')) {
    return url
  }
  let stripped = url.replace(/^file:\/\/\/([A-Za-z]:[\\/])/, '$1')
  if (stripped === url) {
    stripped = url.replace(/^file:\/\//, '')
  }
  try {
    return decodeURIComponent(stripped)
  } catch {
    return stripped
  }
}

export const formatRelativePath = (url: string, paths: string[]): string => {
  if (url.startsWith('app://')) {
    return url
  }

  let result = stripFileScheme(url)
  each(paths, (parent) => {
    if (!parent) {
      return
    }
    if (result.startsWith(parent)) {
      const relative = path.relative(parent, result)
      if (!relative.startsWith('..')) {
        result = relative
        return false // this terminates `each`
      }
    }
  })

  if (path.isAbsolute(result) || /^[A-Za-z]:[\\/]/.test(result)) {
    const sep = result.includes('\\') && !result.includes('/') ? '\\' : path.sep
    return takeRight(split(result, sep).filter(Boolean), 3).join(sep)
  }
  return result
}

const extractPluginIdFromFilename = (filename: string): string | undefined => {
  const normalized = filename.replace(/\\/g, '/')
  for (const pattern of PLUGIN_FRAME_PATTERNS) {
    const match = pattern.exec(normalized)
    if (match?.[1]) {
      return match[1]
    }
  }
  return undefined
}

export const classifyEventOrigin = (
  event: Pick<SentryEvent, 'tags' | 'exception'>,
): { origin: EventOrigin; pluginId?: string } => {
  const area = event.tags?.area
  if (typeof area === 'string' && area.length > 0 && area !== 'poi') {
    return { origin: 'plugin', pluginId: area }
  }

  const values = get(event, 'exception.values')
  if (Array.isArray(values)) {
    for (const value of values) {
      const frames = get(value, 'stacktrace.frames')
      if (!Array.isArray(frames)) {
        continue
      }
      // Inspect from top of stack (most recent call frame) downward.
      for (let i = frames.length - 1; i >= 0; i -= 1) {
        const filename = frames[i]?.filename
        if (typeof filename === 'string' && filename.length > 0) {
          const pluginId = extractPluginIdFromFilename(filename)
          if (pluginId) {
            return { origin: 'plugin', pluginId }
          }
        }
      }
    }
  }

  return { origin: 'core' }
}

export const filterBreadcrumb = <T extends Breadcrumb>(breadcrumb: T): T | null => {
  if (breadcrumb.category && IGNORED_BREADCRUMB_CATEGORIES.has(breadcrumb.category)) {
    return null
  }
  if (breadcrumb.message && IGNORED_BREADCRUMB_MESSAGES.has(breadcrumb.message)) {
    return null
  }
  return breadcrumb
}

const isReportingEnabled = (config?: SentryConfigLike): boolean => {
  const target = config ?? activeConfig
  if (!target) {
    return true
  }
  return Boolean(target.get('poi.misc.exceptionReporting', true))
}

export const updateProxyMode = (mode: unknown): void => {
  Sentry.setTag('proxy_mode', normalizeProxyMode(mode))
}

export const syncPluginsContext = (plugins: ReadonlyArray<SentryPluginSummary>): void => {
  const items = plugins
    .filter((plugin) => Boolean(plugin.id) && plugin.state !== 'not-installed')
    .map((plugin) => ({
      id: plugin.id,
      version: plugin.version,
      enabled: Boolean(plugin.enabled),
      broken: plugin.state === 'broken',
    }))

  Sentry.setContext('plugins', {
    count: items.length,
    activeCount: items.filter((plugin) => plugin.enabled && !plugin.broken).length,
    brokenCount: items.filter((plugin) => plugin.broken).length,
    items,
  })
}

export const recordPluginBreadcrumb = (
  action: PluginLifecycleAction,
  plugin: { id: string; version?: string; state?: string },
): void => {
  if (!plugin.id) {
    return
  }
  Sentry.addBreadcrumb({
    category: 'plugin',
    level: plugin.state === 'broken' ? 'warning' : 'info',
    message: `plugin.${action}: ${plugin.id}`,
    data: {
      id: plugin.id,
      ...(plugin.version ? { version: plugin.version } : {}),
      ...(plugin.state ? { state: plugin.state } : {}),
    },
  })
}

export const flushEarlyErrors = (
  targetWindow: EarlyErrorWindow | undefined,
  config?: SentryConfigLike,
): number => {
  const buffer = targetWindow?.__poiEarlyErrors
  if (!Array.isArray(buffer)) {
    return 0
  }

  const entries = buffer.splice(0, buffer.length)
  if (targetWindow) {
    targetWindow.__poiEarlyErrors = undefined
  }

  if (!isReportingEnabled(config) || entries.length === 0) {
    return 0
  }

  let reported = 0
  for (const entry of entries) {
    const error = entry.error instanceof Error ? entry.error : new Error(String(entry.error))
    Sentry.withScope((scope) => {
      scope.setTag('early_init', 'true')
      scope.setExtra('mechanism', entry.type)
      Sentry.captureException(error)
    })
    reported += 1
  }
  return reported
}

export const init = ({
  build,
  paths,
  config,
  safeMode = false,
  arch = process.arch,
  isDevVersion = false,
  packaging,
}: InitOptions): void => {
  activeConfig = config
  const resolvedPackaging = packaging ?? resolvePackaging({ root: paths[0], isDevVersion })
  const initialProxyMode = normalizeProxyMode(config?.get('proxy.use', 'none'))

  Sentry.init({
    dsn: 'https://5e47d6b6bdb5f3b9979a59d9f01c5fca@o171991.ingest.us.sentry.io/1250935',
    ignoreErrors: ['React is running in production mode', ':17027'],
    beforeSend(event) {
      if (!isReportingEnabled(config)) {
        return null
      }

      // Must run before the paths are shortened
      const plugin = findPluginName(event)
      if (plugin) {
        event.tags = { ...event.tags, plugin }
        event.fingerprint = ['{{ default }}', plugin]
      }

      each(get(event, 'exception.values'), (value) => {
        each(get(value, 'stacktrace.frames'), (frame) => {
          if (frame.filename) {
            frame.filename = formatRelativePath(frame.filename, paths)
          }
        })
      })

      const { origin, pluginId } = classifyEventOrigin(event)
      const resolvedPluginId = pluginId ?? plugin
      const resolvedOrigin: EventOrigin = resolvedPluginId ? 'plugin' : origin
      event.tags = {
        ...event.tags,
        origin: resolvedOrigin,
        ...(resolvedPluginId ? { 'plugin.id': resolvedPluginId } : {}),
        ...(config ? { proxy_mode: normalizeProxyMode(config.get('proxy.use', 'none')) } : {}),
      }

      return event
    },
    beforeBreadcrumb(breadcrumb) {
      return filterBreadcrumb(breadcrumb)
    },
  })

  Sentry.configureScope((scope) => {
    scope.setTag('build', isString(build) && build.length > 0 ? build.substring(0, 8) : 'DEV')
    scope.setTag('safe_mode', String(Boolean(safeMode)))
    scope.setTag('arch', arch)
    scope.setTag('packaging', resolvedPackaging)
    scope.setTag('proxy_mode', initialProxyMode)
  })
}
