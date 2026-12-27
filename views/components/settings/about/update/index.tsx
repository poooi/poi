import { Button, Intent } from '@blueprintjs/core'
import React from 'react'
import { useTranslation } from 'react-i18next'
import { Section } from 'views/components/settings/components/section'
import { SettingRow, SwitchRow } from 'views/components/settings/components/setting-row'
import { checkUpdate } from 'views/services/update'

import { settingEntryAnchor } from '../../schema-types'
import { ABOUT_ENTRY } from '../schema'
import { DownloadProgress } from './download-progress'
import { FCD } from './fcd'
import { WctfDB } from './wctf-db'

export const Update = () => {
  const { t } = useTranslation('setting')
  return (
    <Section title={t('Update')}>
      <DownloadProgress />
      <SettingRow id={settingEntryAnchor(ABOUT_ENTRY.checkUpdate)} stacked>
        <Button variant="outlined" intent={Intent.PRIMARY} onClick={checkUpdate}>
          {t('Check Update')}
        </Button>
      </SettingRow>
      <SwitchRow
        id={settingEntryAnchor(ABOUT_ENTRY.betaUpdate)}
        label={t('Check update of beta version')}
        configName="poi.update.beta"
        defaultValue={false}
      />
      <SettingRow id={settingEntryAnchor(ABOUT_ENTRY.fcd)} label={t('poi internal data')}>
        <FCD />
      </SettingRow>
      <SettingRow
        id={settingEntryAnchor(ABOUT_ENTRY.wctfDb)}
        label={t('Who Calls The Fleet Database')}
      >
        <WctfDB />
      </SettingRow>
    </Section>
  )
}
