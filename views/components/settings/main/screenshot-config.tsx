import * as remote from '@electron/remote'
import React from 'react'
import { useTranslation } from 'react-i18next'
import { ROOT } from 'views/env'

import { FolderPickerConfig } from '../components/folder-picker'
import { Section } from '../components/section'
import { SegmentedConfig } from '../components/segmented'
import { SettingRow, SwitchRow } from '../components/setting-row'

const screenshotPathExclude = [ROOT]
const _rawScreenshotPath = remote.getGlobal('DEFAULT_SCREENSHOT_PATH')
const defaultScreenshotPath = typeof _rawScreenshotPath === 'string' ? _rawScreenshotPath : ''

export const ScreenshotConfig = () => {
  const { t } = useTranslation('setting')
  return (
    <Section title={t('Screenshot')}>
      <SettingRow label={t('Format')} configName="poi.misc.screenshot.format">
        <SegmentedConfig
          configName="poi.misc.screenshot.format"
          defaultValue="png"
          options={[
            { label: 'PNG', value: 'png' },
            { label: 'JPEG', value: 'jpg' },
          ]}
        />
      </SettingRow>

      <SettingRow label={t('Save to')} configName="poi.misc.screenshot.path" stacked>
        <FolderPickerConfig
          label={t('Screenshot Folder')}
          configName="poi.misc.screenshot.path"
          defaultValue={defaultScreenshotPath}
          exclude={screenshotPathExclude}
        />
      </SettingRow>

      <SwitchRow
        label={t('Capture screenshot using canvas directly')}
        configName="poi.misc.screenshot.usecanvas"
        defaultValue={false}
      />
    </Section>
  )
}
