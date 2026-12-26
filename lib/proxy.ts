import { app, session } from 'electron'

import config from './config'
import './game-api-ipc'
import {
  buildProxyUri,
  DEFAULT_HTTP_PROXY_HOST,
  DEFAULT_HTTP_PROXY_PORT,
  DEFAULT_SOCKS5_PROXY_HOST,
  DEFAULT_SOCKS5_PROXY_PORT,
  redactProxyUri,
} from './proxy-uri'
import { log } from './utils'

const getProxyUri = () =>
  buildProxyUri({
    use: config.get('proxy.use'),
    allowDirectFallback: config.get('proxy.allowDirectFallback', false),
    socks5: {
      host: config.get('proxy.socks5.host', DEFAULT_SOCKS5_PROXY_HOST),
      port: config.get('proxy.socks5.port', DEFAULT_SOCKS5_PROXY_PORT),
    },
    http: {
      host: config.get('proxy.http.host', DEFAULT_HTTP_PROXY_HOST),
      port: config.get('proxy.http.port', DEFAULT_HTTP_PROXY_PORT),
      requirePassword: config.get('proxy.http.requirePassword', false),
      username: config.get('proxy.http.username', ''),
      password: config.get('proxy.http.password', ''),
    },
    pacAddr: config.get('proxy.pacAddr'),
  })

const BYPASS_RULES = '<local>;*.google-analytics.com;*.doubleclick.net'

const setProxyConfig = () => {
  const proxyUri = getProxyUri()
  if (config.get('proxy.use') === 'pac') {
    log(`Loading pac script: ${redactProxyUri(proxyUri)}`)
    session.defaultSession.setProxy({
      pacScript: proxyUri,
      proxyBypassRules: BYPASS_RULES,
    })
  } else {
    log(`Loading proxy: ${redactProxyUri(proxyUri)}`)
    session.defaultSession.setProxy({
      proxyRules: proxyUri,
      proxyBypassRules: BYPASS_RULES,
    })
  }
}

app.on('ready', () => {
  setProxyConfig()
})

config.on('config.set', (path: string) => {
  if (path.startsWith('proxy')) {
    setProxyConfig()
  }
})

// backward compatibility
export { default } from './game-api-broadcaster'
