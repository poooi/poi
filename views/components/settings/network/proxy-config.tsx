import { get } from 'lodash'
import React from 'react'
import { useTranslation } from 'react-i18next'
import { IntegerConfig } from 'views/components/settings/components/integer'
import { SettingRow, SwitchRow } from 'views/components/settings/components/setting-row'
import { TextConfig } from 'views/components/settings/components/text'
import { useConfig } from 'views/components/settings/components/use-config'

import { settingEntryAnchor } from '../schema-types'
import { NETWORK_ENTRY } from './schema'

const PROXY_DEFAULTS = {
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

type ProxyType = keyof typeof PROXY_DEFAULTS

interface Props {
  type: ProxyType
  enablePassword?: boolean
}

/** Address and port rows for one proxy type, plus credentials for HTTP. */
export const ProxyConfig = ({ type, enablePassword }: Props) => {
  const { t } = useTranslation('setting')
  const requirePassword = useConfig(`proxy.${type}.requirePassword`, false)
  const hostEntry = type === 'http' ? NETWORK_ENTRY.httpHost : NETWORK_ENTRY.socks5Host
  const portEntry = type === 'http' ? NETWORK_ENTRY.httpPort : NETWORK_ENTRY.socks5Port

  return (
    <>
      <SettingRow
        id={settingEntryAnchor(hostEntry)}
        label={t('Proxy server address')}
        labelFor={`setting-proxy-${type}-host`}
      >
        <TextConfig
          id={`setting-proxy-${type}-host`}
          configName={`proxy.${type}.host`}
          defaultValue={get(PROXY_DEFAULTS, [type, 'host'], '')}
        />
      </SettingRow>

      <SettingRow id={settingEntryAnchor(portEntry)} label={t('Proxy server port')}>
        <IntegerConfig
          clampValueOnBlur
          min={0}
          max={65535}
          configName={`proxy.${type}.port`}
          defaultValue={get(PROXY_DEFAULTS, [type, 'port'], 0)}
        />
      </SettingRow>

      {enablePassword && (
        <>
          <SwitchRow
            id={settingEntryAnchor(NETWORK_ENTRY.httpRequirePassword)}
            label={t('Proxy server requires password')}
            configName={`proxy.${type}.requirePassword`}
            defaultValue={false}
          />
          <SettingRow
            id={settingEntryAnchor(NETWORK_ENTRY.httpUsername)}
            label={t('Username')}
            labelFor={`setting-proxy-${type}-username`}
            indent
          >
            <TextConfig
              id={`setting-proxy-${type}-username`}
              disabled={!requirePassword}
              configName={`proxy.${type}.username`}
              defaultValue={get(PROXY_DEFAULTS, [type, 'username'], '')}
            />
          </SettingRow>
          <SettingRow
            id={settingEntryAnchor(NETWORK_ENTRY.httpPassword)}
            label={t('Password')}
            labelFor={`setting-proxy-${type}-password`}
            indent
          >
            <TextConfig
              id={`setting-proxy-${type}-password`}
              disabled={!requirePassword}
              configName={`proxy.${type}.password`}
              defaultValue={get(PROXY_DEFAULTS, [type, 'password'], '')}
            />
          </SettingRow>
        </>
      )}
    </>
  )
}
