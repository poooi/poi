import React from 'react'
import { useTranslation } from 'react-i18next'

import { Section } from '../components/section'
import { SettingRow, SwitchRow } from '../components/setting-row'
import { ShortcutConfig } from './shortcut-config'

const isMacOS = process.platform === 'darwin'

export const KeyboardConfig = () => {
  const { t } = useTranslation('setting')
  return (
    <Section title={t('Keyboard & window')}>
      <SettingRow label={t('Boss key')} configName="poi.shortcut.bosskey">
        {isMacOS ? (
          <ShortcutConfig configName="poi.shortcut.bosskey.macos" defaultValue="Cmd+H" disabled />
        ) : (
          <ShortcutConfig configName="poi.shortcut.bosskey" />
        )}
      </SettingRow>

      <SettingRow label={t('Search ships and equipment')} configName="poi.shortcut.search">
        <ShortcutConfig configName="poi.shortcut.search" defaultValue="CmdOrCtrl+F" />
      </SettingRow>

      {/* macOS asks from the App menu instead, so say where rather than hide it in a tooltip */}
      <SwitchRow
        label={t('Confirm before exit')}
        description={isMacOS ? t('Set this in the OS X App Menu') : undefined}
        configName="poi.confirm.quit"
        defaultValue={false}
        disabled={isMacOS}
      />
    </Section>
  )
}
