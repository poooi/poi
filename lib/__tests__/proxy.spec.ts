import path from 'path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { buildProxyUri, DEFAULT_HTTP_PROXY_PORT, redactProxyUri } from '../proxy-uri'

const mocks = vi.hoisted(() => {
  type Listener = (...args: unknown[]) => void
  const createEmitter = () => {
    const map = new Map<string, Set<Listener>>()
    return {
      on(event: string, listener: Listener) {
        const set = map.get(event) ?? new Set<Listener>()
        set.add(listener)
        map.set(event, set)
      },
      emit(event: string, ...args: unknown[]) {
        map.get(event)?.forEach((fn) => fn(...args))
      },
    }
  }

  return {
    appEmitter: createEmitter(),
    configEmitter: createEmitter(),
    store: new Map<string, unknown>(),
    setProxy: vi.fn(),
    log: vi.fn(),
  }
})

vi.mock('electron', () => ({
  app: mocks.appEmitter,
  session: {
    defaultSession: {
      setProxy: mocks.setProxy,
    },
  },
}))

vi.mock('../game-api-ipc', () => ({}))
vi.mock('../game-api-broadcaster', () => ({ default: { __broadcaster: true } }))

vi.mock('../config', () => ({
  default: Object.assign(mocks.configEmitter, {
    get: vi.fn((key: string, defaultValue?: unknown) =>
      mocks.store.has(key) ? mocks.store.get(key) : defaultValue,
    ),
  }),
}))

vi.mock('../utils', () => ({
  log: mocks.log,
}))

describe('proxy-uri', () => {
  it('omits ,direct:// by default for HTTP and SOCKS5 proxies', () => {
    expect(
      buildProxyUri({
        use: 'http',
        http: { host: '127.0.0.1', port: 8118 },
      }),
    ).toBe('http://127.0.0.1:8118')

    expect(
      buildProxyUri({
        use: 'socks5',
        socks5: { host: '127.0.0.1', port: 1080 },
      }),
    ).toBe('socks://127.0.0.1:1080')
  })

  it('appends ,direct:// only when allowDirectFallback is true', () => {
    expect(
      buildProxyUri({
        use: 'http',
        allowDirectFallback: true,
        http: { host: '127.0.0.1', port: 8118 },
      }),
    ).toBe('http://127.0.0.1:8118,direct://')

    expect(
      buildProxyUri({
        use: 'socks5',
        allowDirectFallback: true,
        socks5: { host: '127.0.0.1', port: 1080 },
      }),
    ).toBe('socks://127.0.0.1:1080,direct://')
  })

  it('uses 8118 as the default HTTP proxy port', () => {
    expect(DEFAULT_HTTP_PROXY_PORT).toBe(8118)
    expect(buildProxyUri({ use: 'http' })).toBe('http://127.0.0.1:8118')
  })

  it('includes HTTP credentials only when requirePassword is true and both fields are non-empty', () => {
    expect(
      buildProxyUri({
        use: 'http',
        http: {
          host: 'proxy.example.com',
          port: 8080,
          requirePassword: true,
          username: 'teitoku',
          password: 'secret',
        },
      }),
    ).toBe('http://teitoku:secret@proxy.example.com:8080')

    expect(
      buildProxyUri({
        use: 'http',
        http: {
          host: 'proxy.example.com',
          port: 8080,
          requirePassword: false,
          username: 'teitoku',
          password: 'secret',
        },
      }),
    ).toBe('http://proxy.example.com:8080')
  })

  it('returns PAC address or direct:// for pac and none modes', () => {
    expect(buildProxyUri({ use: 'pac', pacAddr: 'https://proxy.example.com/proxy.pac' })).toBe(
      'https://proxy.example.com/proxy.pac',
    )
    expect(buildProxyUri({ use: 'none' })).toBe('direct://')
  })

  it('redacts embedded credentials in proxy URIs', () => {
    expect(redactProxyUri('http://teitoku:secret@127.0.0.1:8118')).toBe('http://127.0.0.1:8118')
    expect(redactProxyUri('socks://127.0.0.1:1080')).toBe('socks://127.0.0.1:1080')
  })
})

describe('lib/proxy live updates', () => {
  beforeEach(() => {
    mocks.store.clear()
    mocks.setProxy.mockClear()
    mocks.log.mockClear()
  })

  it('applies strict rules by default and immediately restores ,direct:// when proxy.allowDirectFallback is enabled', async () => {
    await import('../proxy')

    mocks.store.set('proxy.use', 'http')
    mocks.store.set('proxy.http.host', '127.0.0.1')
    mocks.store.set('proxy.http.port', 8118)
    mocks.store.set('proxy.http.requirePassword', true)
    mocks.store.set('proxy.http.username', 'teitoku')
    mocks.store.set('proxy.http.password', 'supersecret')

    mocks.appEmitter.emit('ready')

    expect(mocks.setProxy).toHaveBeenLastCalledWith({
      proxyRules: 'http://teitoku:supersecret@127.0.0.1:8118',
      proxyBypassRules: '<local>;*.google-analytics.com;*.doubleclick.net',
    })
    // Logged message must not contain credentials
    expect(mocks.log).toHaveBeenLastCalledWith('Loading proxy: http://127.0.0.1:8118')

    // Opt in to direct fallback -> immediately updates session proxy rules
    mocks.store.set('proxy.allowDirectFallback', true)
    mocks.configEmitter.emit('config.set', 'proxy.allowDirectFallback')

    expect(mocks.setProxy).toHaveBeenLastCalledWith({
      proxyRules: 'http://teitoku:supersecret@127.0.0.1:8118,direct://',
      proxyBypassRules: '<local>;*.google-analytics.com;*.doubleclick.net',
    })
  })

  it('preserves module.exports = exports.default for backward-compatible remote.require', async () => {
    const { transformFileAsync } = await import('@babel/core')
    const result = await transformFileAsync(path.join(__dirname, '..', 'proxy.ts'), {
      configFile: path.join(__dirname, '..', '..', 'babel.config.js'),
    })
    expect(result?.code).toMatch(/module\.exports = exports\.default/)
  }, 60_000)
})
