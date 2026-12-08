import { HTMLSelect } from '@blueprintjs/core'
import { map, entries } from 'lodash'
import path from 'path'
import React from 'react'
import { useTranslation } from 'react-i18next'
import { Section } from 'views/components/settings/components/section'
import { SettingRow, SwitchRow } from 'views/components/settings/components/setting-row'
import { useConfig } from 'views/components/settings/components/use-config'
import { ROOT } from 'views/env'

const MIRRORS: Record<string, { name: string }> = require(
  path.join(ROOT, 'assets', 'data', 'mirror.json'),
)

const MIRROR_OPTIONS = map(entries(MIRRORS), ([server, { name }]) => ({
  name,
  value: server,
}))

/** Plugin behaviour options, shown above the plugin list in the Plugins tab. */
export const PluginOptions = () => {
  const { t } = useTranslation('setting')
  const autoswitch = useConfig('poi.autoswitch.enabled', true)
  const mirror = useConfig(
    'packageManager.mirrorName',
    navigator.language === 'zh-CN' ? 'taobao' : 'npm',
  )

  return (
    <Section title={t('Plugin options')}>
      <SwitchRow
        label={t('Switch to Plugin Automatically')}
        configName="poi.autoswitch.enabled"
        defaultValue
      />
      <SwitchRow
        label={t('Enable autoswitch for main panel')}
        configName="poi.autoswitch.main"
        defaultValue
        disabled={!autoswitch}
        indent
      />
      <SwitchRow
        label={t('Update plugins at startup')}
        configName="packageManager.enableAutoUpdate"
        defaultValue
      />
      <SwitchRow
        label={t('Try plugin beta version')}
        configName="packageManager.enableBetaPluginCheck"
      />
      <SettingRow label={t('npm server')} labelFor="setting-npm-mirror">
        <HTMLSelect
          id="setting-npm-mirror"
          value={mirror}
          onChange={(e) => config.set('packageManager.mirrorName', e.currentTarget.value)}
        >
          {MIRROR_OPTIONS.map(({ name, value }) => (
            <option key={value} value={value}>
              {name}
            </option>
          ))}
        </HTMLSelect>
      </SettingRow>
    </Section>
  )
}
