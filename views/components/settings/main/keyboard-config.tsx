import React from 'react'
import { useTranslation } from 'react-i18next'

import { Section } from '../components/section'
import { SettingRow, SwitchRow } from '../components/setting-row'
import { settingEntryAnchor } from '../schema-types'
import { GENERAL_ENTRY } from './schema'
import { ShortcutConfig } from './shortcut-config'

const isMacOS = process.platform === 'darwin'

export const KeyboardConfig = () => {
  const { t } = useTranslation('setting')
  return (
    <Section title={t('Keyboard & window')}>
      <SettingRow id={settingEntryAnchor(GENERAL_ENTRY.bossKey)} label={t('Boss key')}>
        {isMacOS ? (
          <ShortcutConfig configName="poi.shortcut.bosskey.macos" defaultValue="Cmd+H" disabled />
        ) : (
          <ShortcutConfig configName="poi.shortcut.bosskey" />
        )}
      </SettingRow>

      <SettingRow
        id={settingEntryAnchor(GENERAL_ENTRY.searchShortcut)}
        label={t('Search ships and equipment')}
      >
        <ShortcutConfig configName="poi.shortcut.search" defaultValue="CmdOrCtrl+F" />
      </SettingRow>

      {/* macOS asks from the App menu instead, so say where rather than hide it in a tooltip */}
      <SwitchRow
        id={settingEntryAnchor(GENERAL_ENTRY.confirmQuit)}
        label={t('Confirm before exit')}
        description={isMacOS ? t('Set this in the OS X App Menu') : undefined}
        configName="poi.confirm.quit"
        defaultValue={false}
        disabled={isMacOS}
      />
    </Section>
  )
}
