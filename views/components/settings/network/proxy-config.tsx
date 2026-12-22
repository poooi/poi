import { get } from 'lodash'
import React from 'react'
import { useTranslation } from 'react-i18next'
import { IntegerConfig } from 'views/components/settings/components/integer'
import { SettingRow, SwitchRow } from 'views/components/settings/components/setting-row'
import { TextConfig } from 'views/components/settings/components/text'
import { useConfig } from 'views/components/settings/components/use-config'

const DEFAULT = {
  http: {
    host: '127.0.0.1',
    port: 8099,
    requirePassword: false,
    username: '',
    password: '',
  },
  socks5: {
    host: '127.0.0.1',
    port: 1080,
  },
}

type ProxyType = keyof typeof DEFAULT

interface Props {
  type: ProxyType
  enablePassword?: boolean
}

/** Address and port rows for one proxy type, plus credentials for HTTP. */
export const ProxyConfig = ({ type, enablePassword }: Props) => {
  const { t } = useTranslation('setting')
  const requirePassword = useConfig(`proxy.${type}.requirePassword`, false)

  return (
    <>
      <SettingRow
        label={t('Proxy server address')}
        labelFor={`setting-proxy-${type}-host`}
        configName={`proxy.${type}.host`}
      >
        <TextConfig
          id={`setting-proxy-${type}-host`}
          configName={`proxy.${type}.host`}
          defaultValue={get(DEFAULT, [type, 'host'], '')}
        />
      </SettingRow>

      <SettingRow label={t('Proxy server port')} configName={`proxy.${type}.port`}>
        <IntegerConfig
          clampValueOnBlur
          min={0}
          max={65535}
          configName={`proxy.${type}.port`}
          defaultValue={get(DEFAULT, [type, 'port'], 0)}
        />
      </SettingRow>

      {enablePassword && (
        <>
          <SwitchRow
            label={t('Proxy server requires password')}
            configName={`proxy.${type}.requirePassword`}
            defaultValue={false}
          />
          <SettingRow
            label={t('Username')}
            labelFor={`setting-proxy-${type}-username`}
            configName={`proxy.${type}.username`}
            indent
          >
            <TextConfig
              id={`setting-proxy-${type}-username`}
              disabled={!requirePassword}
              configName={`proxy.${type}.username`}
              defaultValue={get(DEFAULT, [type, 'username'], '')}
            />
          </SettingRow>
          <SettingRow
            label={t('Password')}
            labelFor={`setting-proxy-${type}-password`}
            configName={`proxy.${type}.password`}
            indent
          >
            <TextConfig
              id={`setting-proxy-${type}-password`}
              disabled={!requirePassword}
              configName={`proxy.${type}.password`}
              defaultValue={get(DEFAULT, [type, 'password'], '')}
            />
          </SettingRow>
        </>
      )}
    </>
  )
}
