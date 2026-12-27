import React from 'react'
import { useTranslation } from 'react-i18next'
import { IntegerConfig } from 'views/components/settings/components/integer'
import { SettingRow, SwitchRow } from 'views/components/settings/components/setting-row'
import { useConfig } from 'views/components/settings/components/use-config'

import { settingEntryAnchor } from '../../schema-types'
import { GAMING_ENTRY } from '../schema'

const SLOT_CHECK_DEFAULTS = {
  ship: 4,
  item: 10,
} as const

interface Props {
  type: 'ship' | 'item'
}

/** Warn before sortie when free ship / equipment slots drop to the threshold. */
export const SlotCheckConfig = ({ type }: Props) => {
  const { t } = useTranslation('setting')
  const enable = useConfig(`poi.mapStartCheck.${type}.enable`, false)
  const checkEntry = type === 'ship' ? GAMING_ENTRY.shipSlotCheck : GAMING_ENTRY.itemSlotCheck
  const thresholdEntry =
    type === 'ship' ? GAMING_ENTRY.shipSlotThreshold : GAMING_ENTRY.itemSlotThreshold

  return (
    <>
      <SwitchRow
        id={settingEntryAnchor(checkEntry)}
        label={t(`setting:${type} slots`)}
        configName={`poi.mapStartCheck.${type}.enable`}
        defaultValue={false}
      />
      <SettingRow id={settingEntryAnchor(thresholdEntry)} label={t('Threshold')} indent>
        <IntegerConfig
          clampValueOnBlur
          min={0}
          max={1000}
          configName={`poi.mapStartCheck.${type}.minFreeSlots`}
          defaultValue={SLOT_CHECK_DEFAULTS[type]}
          disabled={!enable}
        />
      </SettingRow>
    </>
  )
}
