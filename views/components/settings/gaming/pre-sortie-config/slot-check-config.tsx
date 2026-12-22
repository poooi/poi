import React from 'react'
import { useTranslation } from 'react-i18next'
import { IntegerConfig } from 'views/components/settings/components/integer'
import { SettingRow, SwitchRow } from 'views/components/settings/components/setting-row'
import { useConfig } from 'views/components/settings/components/use-config'

interface Props {
  type: 'ship' | 'item'
}

/** Warn before sortie when free ship / equipment slots drop to the threshold. */
export const SlotCheckConfig = ({ type }: Props) => {
  const { t } = useTranslation('setting')
  const enable = useConfig(`poi.mapStartCheck.${type}.enable`, false)

  return (
    <>
      <SwitchRow
        label={t(`setting:${type} slots`)}
        configName={`poi.mapStartCheck.${type}.enable`}
        defaultValue={false}
      />
      <SettingRow
        label={t('Threshold')}
        configName={`poi.mapStartCheck.${type}.minFreeSlots`}
        indent
      >
        <IntegerConfig
          clampValueOnBlur
          min={0}
          max={1000}
          configName={`poi.mapStartCheck.${type}.minFreeSlots`}
          defaultValue={0}
          disabled={!enable}
        />
      </SettingRow>
    </>
  )
}
