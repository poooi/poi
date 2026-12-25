import { HTMLSelect } from '@blueprintjs/core'
import { map, entries } from 'lodash'
import path from 'path'
import React from 'react'
import { useTranslation } from 'react-i18next'
import { SettingRow, SwitchRow } from 'views/components/settings/components/setting-row'
import { useConfig } from 'views/components/settings/components/use-config'
import { ROOT } from 'views/env'

import { settingEntryAnchor } from '../schema-types'
import { PLUGIN_ENTRY } from './schema'

const MIRRORS: Record<string, { name: string }> = require(
  path.join(ROOT, 'assets', 'data', 'mirror.json'),
)

const MIRROR_OPTIONS = map(entries(MIRRORS), ([server, { name }]) => ({
  name,
  value: server,
}))

/** Plugin behaviour options, opened from the Options button in the Plugins tab's toolbar. */
export const PluginOptions = () => {
  const { t } = useTranslation('setting')
  const autoswitch = useConfig('poi.autoswitch.enabled', true)
  const mirror = useConfig(
    'packageManager.mirrorName',
    navigator.language === 'zh-CN' ? 'taobao' : 'npm',
  )

  return (
    <>
      <SwitchRow
        id={settingEntryAnchor(PLUGIN_ENTRY.autoswitch)}
        label={t('Switch to Plugin Automatically')}
        configName="poi.autoswitch.enabled"
        defaultValue
      />
      <SwitchRow
        id={settingEntryAnchor(PLUGIN_ENTRY.autoswitchMain)}
        label={t('Enable autoswitch for main panel')}
        configName="poi.autoswitch.main"
        defaultValue
        disabled={!autoswitch}
        indent
      />
      <SwitchRow
        id={settingEntryAnchor(PLUGIN_ENTRY.autoUpdate)}
        label={t('Update plugins at startup')}
        configName="packageManager.enableAutoUpdate"
        defaultValue
      />
      <SwitchRow
        id={settingEntryAnchor(PLUGIN_ENTRY.beta)}
        label={t('Try plugin beta version')}
        configName="packageManager.enableBetaPluginCheck"
      />
      <SettingRow
        id={settingEntryAnchor(PLUGIN_ENTRY.npmMirror)}
        label={t('npm server')}
        labelFor="setting-npm-mirror"
      >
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
    </>
  )
}
