import React from 'react'
import { useTranslation } from 'react-i18next'
import { SwitchRow } from 'views/components/settings/components/setting-row'
import { useConfig } from 'views/components/settings/components/use-config'

export const UnusedSlotCheckConfig = () => {
  const { t } = useTranslation('setting')
  const enable = useConfig('poi.unusedEquipmentSlotCheck.enable', false)

  return (
    <>
      <SwitchRow
        configName="poi.unusedEquipmentSlotCheck.enable"
        label={t('Display Unused Equipment Slot Notification')}
      />
      <SwitchRow
        configName="poi.unusedEquipmentSlotCheck.ignoreUnlocked"
        disabled={!enable}
        label={t('Ignore Unlocked Ships')}
        indent
      />
    </>
  )
}
