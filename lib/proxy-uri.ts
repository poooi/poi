export const DEFAULT_HTTP_PROXY_HOST = '127.0.0.1'
export const DEFAULT_HTTP_PROXY_PORT = 8118
export const DEFAULT_SOCKS5_PROXY_HOST = '127.0.0.1'
export const DEFAULT_SOCKS5_PROXY_PORT = 1080

export interface ProxyUriOptions {
  use?: string
  allowDirectFallback?: boolean
  socks5?: {
    host?: string
    port?: number
  }
  http?: {
    host?: string
    port?: number
    requirePassword?: boolean
    username?: string
    password?: string
  }
  pacAddr?: string
}

export const buildProxyUri = (options: ProxyUriOptions): string => {
  const fallbackSuffix = options.allowDirectFallback ? ',direct://' : ''

  switch (options.use) {
    // HTTP Request via SOCKS5 proxy
    case 'socks5': {
      const socksHost = options.socks5?.host ?? DEFAULT_SOCKS5_PROXY_HOST
      const socksPort = options.socks5?.port ?? DEFAULT_SOCKS5_PROXY_PORT
      return `socks://${socksHost}:${socksPort}${fallbackSuffix}`
    }
    // HTTP Request via HTTP proxy
    case 'http': {
      const host = options.http?.host ?? DEFAULT_HTTP_PROXY_HOST
      const port = options.http?.port ?? DEFAULT_HTTP_PROXY_PORT
      const requirePassword = options.http?.requirePassword ?? false
      const username = options.http?.username ?? ''
      const password = options.http?.password ?? ''
      const useAuth = requirePassword && username !== '' && password !== ''
      const strAuth = `${username}:${password}@`
      return `http://${useAuth ? strAuth : ''}${host}:${port}${fallbackSuffix}`
    }
    // PAC
    case 'pac': {
      return options.pacAddr ?? ''
    }
  }
  return 'direct://'
}

/** Strips any embedded `user:pass@` credentials before logging or displaying proxy rules. */
export const redactProxyUri = (uri: string): string =>
  uri.replace(/(\b[a-z][a-z0-9+.-]*:\/\/)[^/@\s]+@/gi, '$1')
