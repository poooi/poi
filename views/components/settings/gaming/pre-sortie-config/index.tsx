import React from 'react'
import { useTranslation } from 'react-i18next'
import { Section } from 'views/components/settings/components/section'
import { SwitchRow } from 'views/components/settings/components/setting-row'

import { settingEntryAnchor } from '../../schema-types'
import { GAMING_ENTRY } from '../schema'
import { SlotCheckConfig } from './slot-check-config'
import { UnusedSlotCheckConfig } from './unused-slot-check-config'

export const PreSortieConfig = () => {
  const { t } = useTranslation('setting')
  return (
    <Section title={t('Pre-Sortie Check')}>
      <SlotCheckConfig type="ship" />
      <SlotCheckConfig type="item" />
      <SwitchRow
        id={settingEntryAnchor(GAMING_ENTRY.eventSortieCheck)}
        label={t('Display Event Ship Locking Notification')}
        configName="poi.eventSortieCheck.enable"
        defaultValue={true}
      />
      <SwitchRow
        id={settingEntryAnchor(GAMING_ENTRY.expeditionResupplyCheck)}
        label={t('Display Expedition Resupply Notification')}
        configName="poi.expeditionResupplyCheck.enable"
        defaultValue={false}
      />
      <UnusedSlotCheckConfig />
    </Section>
  )
}
