import { Intent } from '@blueprintjs/core'
import { get } from 'lodash'
import React, { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { styled } from 'styled-components'
import { IntegerConfig } from 'views/components/settings/components/integer'
import { SettingRow, SwitchRow } from 'views/components/settings/components/setting-row'
import { TextConfig } from 'views/components/settings/components/text'
import { useConfig } from 'views/components/settings/components/use-config'

import { settingEntryAnchor } from '../schema-types'
import { NETWORK_ENTRY } from './schema'

const MIN_PROXY_PORT = 1
const MAX_PROXY_PORT = 65535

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

const isValidProxyPort = (value: unknown): boolean =>
  typeof value === 'number' &&
  Number.isInteger(value) &&
  value >= MIN_PROXY_PORT &&
  value <= MAX_PROXY_PORT

const PortValidationError = styled.span`
  color: var(--bp-intent-danger, #cd4246);
`

type ProxyType = keyof typeof PROXY_DEFAULTS

interface Props {
  type: ProxyType
  enablePassword?: boolean
}

/** Address and port rows for one proxy type, plus credentials for HTTP. */
export const ProxyConfig = ({ type, enablePassword }: Props) => {
  const { t } = useTranslation('setting')
  const requirePassword = useConfig(`proxy.${type}.requirePassword`, false)
  const storedPort = useConfig(`proxy.${type}.port`, PROXY_DEFAULTS[type].port)
  const [portDraft, setPortDraft] = useState<{
    value?: number
    raw?: string
  }>({})

  const handlePortDraftChange = useCallback(
    (valueAsNumber: number | undefined, valueAsString: string | undefined) => {
      setPortDraft({ value: valueAsNumber, raw: valueAsString })
    },
    [],
  )

  const hasDraft = portDraft.raw !== undefined
  const isPortInvalid = hasDraft
    ? portDraft.raw?.trim() === '' || !isValidProxyPort(portDraft.value)
    : !isValidProxyPort(storedPort)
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

      <SettingRow
        id={settingEntryAnchor(portEntry)}
        label={t('Proxy server port')}
        description={
          isPortInvalid ? (
            <PortValidationError role="alert">
              {t('proxy-port-invalid', { min: MIN_PROXY_PORT, max: MAX_PROXY_PORT })}
            </PortValidationError>
          ) : undefined
        }
      >
        <IntegerConfig
          clampValueOnBlur
          min={MIN_PROXY_PORT}
          max={MAX_PROXY_PORT}
          intent={isPortInvalid ? Intent.DANGER : Intent.NONE}
          onDraftChange={handlePortDraftChange}
          configName={`proxy.${type}.port`}
          defaultValue={get(PROXY_DEFAULTS, [type, 'port'], PROXY_DEFAULTS.http.port)}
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
