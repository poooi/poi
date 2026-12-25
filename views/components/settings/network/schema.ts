import type { SettingsEntry, SettingsTabSchema } from '../schema-types'

export const NETWORK_TAB_ID = 2
export const NETWORK_TAB_TITLE = 'Network'

export const NETWORK_ENTRY = {
  proxyType: 'network.proxy-type',
  httpHost: 'network.http-host',
  httpPort: 'network.http-port',
  httpRequirePassword: 'network.http-require-password',
  httpUsername: 'network.http-username',
  httpPassword: 'network.http-password',
  socks5Host: 'network.socks5-host',
  socks5Port: 'network.socks5-port',
  pacAddress: 'network.pac-address',
  connectionTest: 'network.connection-test',
  customCa: 'network.custom-ca',
} as const

export const PROXY_DEFAULTS = {
  http: {
    host: '127.0.0.1',
    port: 8118,
    requirePassword: false,
    username: '',
    password: '',
  },
  socks5: {
    host: '127.0.0.1',
    port: 1080,
  },
} as const

export const createNetworkSchema = (): SettingsTabSchema => ({
  id: NETWORK_TAB_ID,
  title: NETWORK_TAB_TITLE,
  sections: [
    {
      id: 'network.proxy',
      title: 'Proxy',
      entries: [
        {
          id: NETWORK_ENTRY.proxyType,
          label: 'Type',
          options: {
            http: 'HTTP',
            socks5: 'Socks5',
            pac: 'PAC',
            none: 'No proxy',
          },
          aliases: ['HTTP', 'SOCKS5', 'PAC'],
          compare: 'proxy.use',
        } satisfies SettingsEntry,
        {
          id: NETWORK_ENTRY.httpHost,
          label: 'Proxy server address',
          qualifier: 'HTTP',
          aliases: ['HTTP'],
          blockedBy: (c) => (c.proxy?.use === 'http' ? undefined : NETWORK_ENTRY.proxyType),
          compare: 'proxy.http.host',
        } satisfies SettingsEntry,
        {
          id: NETWORK_ENTRY.httpPort,
          label: 'Proxy server port',
          qualifier: 'HTTP',
          aliases: ['HTTP'],
          blockedBy: (c) => (c.proxy?.use === 'http' ? undefined : NETWORK_ENTRY.proxyType),
          compare: 'proxy.http.port',
        } satisfies SettingsEntry,
        {
          id: NETWORK_ENTRY.httpRequirePassword,
          label: 'Proxy server requires password',
          qualifier: 'HTTP',
          aliases: ['HTTP'],
          blockedBy: (c) => (c.proxy?.use === 'http' ? undefined : NETWORK_ENTRY.proxyType),
          compare: 'proxy.http.requirePassword',
        } satisfies SettingsEntry,
        {
          id: NETWORK_ENTRY.httpUsername,
          label: 'Username',
          qualifier: 'HTTP',
          aliases: ['HTTP'],
          blockedBy: (c) => {
            if (c.proxy?.use !== 'http') return NETWORK_ENTRY.proxyType
            return c.proxy?.http?.requirePassword ? undefined : NETWORK_ENTRY.httpRequirePassword
          },
        } satisfies SettingsEntry,
        {
          id: NETWORK_ENTRY.httpPassword,
          label: 'Password',
          qualifier: 'HTTP',
          aliases: ['HTTP'],
          blockedBy: (c) => {
            if (c.proxy?.use !== 'http') return NETWORK_ENTRY.proxyType
            return c.proxy?.http?.requirePassword ? undefined : NETWORK_ENTRY.httpRequirePassword
          },
        } satisfies SettingsEntry,
        {
          id: NETWORK_ENTRY.socks5Host,
          label: 'Proxy server address',
          qualifier: 'SOCKS5',
          aliases: ['SOCKS5'],
          blockedBy: (c) => (c.proxy?.use === 'socks5' ? undefined : NETWORK_ENTRY.proxyType),
          compare: 'proxy.socks5.host',
        } satisfies SettingsEntry,
        {
          id: NETWORK_ENTRY.socks5Port,
          label: 'Proxy server port',
          qualifier: 'SOCKS5',
          aliases: ['SOCKS5'],
          blockedBy: (c) => (c.proxy?.use === 'socks5' ? undefined : NETWORK_ENTRY.proxyType),
          compare: 'proxy.socks5.port',
        } satisfies SettingsEntry,
        {
          id: NETWORK_ENTRY.pacAddress,
          label: 'PAC address',
          aliases: ['PAC'],
          blockedBy: (c) => (c.proxy?.use === 'pac' ? undefined : NETWORK_ENTRY.proxyType),
          compare: (current, defaults) =>
            (current.proxy?.pacAddr ?? '') !== (defaults.proxy?.pacAddr ?? ''),
        } satisfies SettingsEntry,
      ],
    },
    {
      id: 'network.connection-test',
      title: 'Connection test',
      entries: [
        {
          id: NETWORK_ENTRY.connectionTest,
          label: 'Connection test',
          description: 'connection-test-description',
          aliases: ['Start testing'],
        } satisfies SettingsEntry,
      ],
    },
    {
      id: 'network.custom-ca',
      title: 'Custom Certificate Authority',
      entries: [
        {
          id: NETWORK_ENTRY.customCa,
          label: 'Custom Certificate Authority',
          description: 'custom-certificate-authority-description',
          aliases: ['CA', 'PEM'],
          compare: (current, defaults) =>
            (current.poi?.network?.customCertificateAuthority ?? '') !==
            (defaults.poi?.network?.customCertificateAuthority ?? ''),
        } satisfies SettingsEntry,
      ],
    },
  ],
})
