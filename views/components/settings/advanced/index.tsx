import React from 'react'
import { useTranslation } from 'react-i18next'

import { Section, SettingsPage } from '../components/section'
import { SwitchRow } from '../components/setting-row'
import { McpConfig } from './mcp-config'
import { StorageConfig } from './storage-config'

const isWindows = process.platform === 'win32'

/** Performance and startup behaviour. */
export const SystemConfig = () => {
  const { t } = useTranslation('setting')
  return (
    <Section title={t('System')}>
      <SwitchRow
        label={t('Disable Hardware Acceleration')}
        configName="poi.misc.disablehwaccel"
        requiresRestart
      />
      <SwitchRow
        label={t('Enter safe mode on next startup')}
        configName="poi.misc.safemode"
        requiresRestart
      />
      <SwitchRow
        label={t('Show network status in notification bar')}
        configName="poi.misc.networklog"
        defaultValue
      />
      {isWindows && (
        <SwitchRow
          label={t('Create shortcut on startup')}
          description={t('Notification may not be working without shortcut')}
          configName="poi.misc.shortcut"
          defaultValue
        />
      )}
    </Section>
  )
}

/** Login and region hacks: only useful when the game does not load. */
export const WorkaroundConfig = () => {
  const { t } = useTranslation('setting')
  return (
    <Section title={t('Game access workarounds')}>
      <SwitchRow
        label={t('Editing DMM Cookie Region Flag')}
        description={t('workaround-description')}
        configName="poi.misc.dmmcookie"
      />
      <SwitchRow
        label={t('Bypass Google login restriction')}
        configName="poi.misc.bypassgooglerestriction"
      />
      <SwitchRow
        label={t('Prevent DMM Network Change Popup')}
        configName="poi.misc.disablenetworkalert"
      />
    </Section>
  )
}

export const PrivacyConfig = () => {
  const { t } = useTranslation('setting')
  return (
    <Section title={t('Privacy')}>
      <SwitchRow
        label={t('Send data to Google Analytics')}
        configName="poi.misc.analytics"
        defaultValue
      />
      <SwitchRow
        label={t('Send program exceptions to poi team')}
        configName="poi.misc.exceptionReporting"
        defaultValue
      />
    </Section>
  )
}

/** The Advanced tab: storage, system, workarounds, privacy and the MCP server. */
export const AdvancedSettings = () => (
  <SettingsPage>
    <StorageConfig />
    <SystemConfig />
    <WorkaroundConfig />
    <PrivacyConfig />
    <McpConfig />
  </SettingsPage>
)
