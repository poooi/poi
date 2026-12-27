import * as remote from '@electron/remote'
import React from 'react'
import { useTranslation } from 'react-i18next'
import { ROOT } from 'views/env'

import { FolderPickerConfig } from '../components/folder-picker'
import { Section } from '../components/section'
import { SegmentedConfig } from '../components/segmented'
import { SettingRow, SwitchRow } from '../components/setting-row'
import { settingEntryAnchor } from '../schema-types'
import { GENERAL_ENTRY } from './schema'

const screenshotPathExclude = [ROOT]
const _rawScreenshotPath = remote.getGlobal('DEFAULT_SCREENSHOT_PATH')
const defaultScreenshotPath = typeof _rawScreenshotPath === 'string' ? _rawScreenshotPath : ''

export const ScreenshotConfig = () => {
  const { t } = useTranslation('setting')
  return (
    <Section title={t('Screenshot')}>
      <SettingRow id={settingEntryAnchor(GENERAL_ENTRY.screenshotFormat)} label={t('Format')}>
        <SegmentedConfig
          configName="poi.misc.screenshot.format"
          defaultValue="png"
          options={[
            { label: 'PNG', value: 'png' },
            { label: 'JPEG', value: 'jpg' },
          ]}
        />
      </SettingRow>

      <SettingRow
        id={settingEntryAnchor(GENERAL_ENTRY.screenshotPath)}
        label={t('Save to')}
        stacked
      >
        <FolderPickerConfig
          label={t('Screenshot Folder')}
          configName="poi.misc.screenshot.path"
          defaultValue={defaultScreenshotPath}
          exclude={screenshotPathExclude}
        />
      </SettingRow>

      <SwitchRow
        id={settingEntryAnchor(GENERAL_ENTRY.screenshotCanvas)}
        label={t('Capture screenshot using canvas directly')}
        configName="poi.misc.screenshot.usecanvas"
        defaultValue={false}
      />
    </Section>
  )
}
