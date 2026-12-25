import React from 'react'
import { useTranslation } from 'react-i18next'
import { SwitchRow } from 'views/components/settings/components/setting-row'
import { useConfig } from 'views/components/settings/components/use-config'

import { settingEntryAnchor } from '../../schema-types'
import { GAMING_ENTRY } from '../schema'

export const UnusedSlotCheckConfig = () => {
  const { t } = useTranslation('setting')
  const enable = useConfig('poi.unusedEquipmentSlotCheck.enable', false)

  return (
    <>
      <SwitchRow
        id={settingEntryAnchor(GAMING_ENTRY.unusedEquipmentCheck)}
        configName="poi.unusedEquipmentSlotCheck.enable"
        label={t('Display Unused Equipment Slot Notification')}
      />
      <SwitchRow
        id={settingEntryAnchor(GAMING_ENTRY.unusedEquipmentIgnoreUnlocked)}
        configName="poi.unusedEquipmentSlotCheck.ignoreUnlocked"
        disabled={!enable}
        label={t('Ignore Unlocked Ships')}
        indent
      />
    </>
  )
}
