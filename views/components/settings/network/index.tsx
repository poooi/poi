import { HTMLSelect } from '@blueprintjs/core'
import React from 'react'
import { useTranslation } from 'react-i18next'
import { Section, SettingsPage } from 'views/components/settings/components/section'
import { SettingRow, SwitchRow } from 'views/components/settings/components/setting-row'
import { TextConfig } from 'views/components/settings/components/text'
import { useConfig } from 'views/components/settings/components/use-config'

import { settingEntryAnchor } from '../schema-types'
import { ConnectionTest } from './connection-test'
import { CustomCertificateAuthority } from './custom-certificate-authority'
import { ProxyConfig } from './proxy-config'
import { NETWORK_ENTRY } from './schema'

export const ProxiesConfig = () => {
  const { t } = useTranslation('setting')
  const use = useConfig('proxy.use', 'none')

  const handleChangeUse = (e: React.ChangeEvent<HTMLSelectElement>) => {
    config.set('proxy.use', e.currentTarget.value)
  }

  return (
    <Section title={t('Proxy')}>
      <SettingRow
        id={settingEntryAnchor(NETWORK_ENTRY.proxyType)}
        label={t('Type')}
        labelFor="setting-proxy-type"
        description={use === 'none' ? t('Will connect to server directly') : undefined}
      >
        <HTMLSelect id="setting-proxy-type" value={use} onChange={handleChangeUse}>
          <option value="http">HTTP {t('proxy')}</option>
          <option value="socks5">Socks5 {t('proxy')}</option>
          <option value="pac">
            PAC {t('file')} ({t('Experimental')})
          </option>
          <option value="none">{t('No proxy')}</option>
        </HTMLSelect>
      </SettingRow>

      {use === 'http' && <ProxyConfig type="http" enablePassword />}
      {use === 'socks5' && <ProxyConfig type="socks5" />}
      {(use === 'http' || use === 'socks5') && (
        <SwitchRow
          id={settingEntryAnchor(NETWORK_ENTRY.allowDirectFallback)}
          label={t('Allow direct fallback')}
          description={t('allow-direct-fallback-description')}
          configName="proxy.allowDirectFallback"
          defaultValue={false}
        />
      )}
      {use === 'pac' && (
        <SettingRow
          id={settingEntryAnchor(NETWORK_ENTRY.pacAddress)}
          label={t('PAC address')}
          labelFor="setting-proxy-pac"
          stacked
        >
          <TextConfig id="setting-proxy-pac" configName="proxy.pacAddr" defaultValue="" fill />
        </SettingRow>
      )}
    </Section>
  )
}

export const NetworkConfig = () => {
  const { t } = useTranslation('setting')
  return (
    <SettingsPage>
      <ProxiesConfig />
      <Section title={t('Connection test')}>
        <ConnectionTest />
      </Section>
      <Section title={t('Custom Certificate Authority')}>
        <CustomCertificateAuthority />
      </Section>
    </SettingsPage>
  )
}
