import { Classes, Slider } from '@blueprintjs/core'
import { capitalize } from 'lodash'
import React from 'react'
import { useTranslation } from 'react-i18next'
import { styled } from 'styled-components'
import { IntegerConfig } from 'views/components/settings/components/integer'
import { Section } from 'views/components/settings/components/section'
import { SettingRow, SwitchRow } from 'views/components/settings/components/setting-row'
import { useConfig } from 'views/components/settings/components/use-config'
import { config } from 'views/env'
import notifCenter from 'views/env-parts/notif-center'

import { settingEntryAnchor } from '../schema-types'
import { GAMING_ENTRY } from './schema'

/* the value is read out in the description, so the slider needs no tick labels and fits 360px */
const VolumeSlider = styled(Slider)`
  width: 150px;
  min-width: 0;
  margin: 0 8px;
`

const formatVolume = (value: number) => `${Math.round(value * 100)}%`

type NotifyType = 'construction' | 'expedition' | 'repair' | 'morale' | 'battleEnd' | 'others'

const NOTIFY_TYPE_ENTRY: Record<NotifyType, string> = {
  construction: GAMING_ENTRY.notifyConstruction,
  expedition: GAMING_ENTRY.notifyExpedition,
  repair: GAMING_ENTRY.notifyRepair,
  morale: GAMING_ENTRY.notifyMorale,
  battleEnd: GAMING_ENTRY.notifyBattleEnd,
  others: GAMING_ENTRY.notifyOthers,
}

const TypeSwitch = ({ type, disabled }: { type: NotifyType; disabled: boolean }) => {
  const { t } = useTranslation('setting')
  return (
    <SwitchRow
      id={settingEntryAnchor(NOTIFY_TYPE_ENTRY[type])}
      label={t(capitalize(type))}
      configName={`poi.notify.${type}.enabled`}
      defaultValue={true}
      disabled={disabled}
    />
  )
}

/**
 * One switch per kind of notification, each followed (indented) by the options that only
 * matter while it is on: expedition lead time, the morale threshold, battle-end conditions.
 */
export const NotificationConfig = () => {
  const { t } = useTranslation('setting')
  const enabled = useConfig('poi.notify.enabled', true)
  const expedition = useConfig('poi.notify.expedition.enabled', true)
  const morale = useConfig('poi.notify.morale.enabled', true)
  const battleEnd = useConfig('poi.notify.battleEnd.enabled', true)
  const volume = useConfig('poi.notify.volume', 0.8)

  const handleChangeVolume = (value: number) => {
    config.set('poi.notify.volume', value)
  }

  // play a sample at the new volume once the handle is let go
  const handleReleaseVolume = () => {
    notifCenter.notify({ message: '' })
  }

  return (
    <Section title={t('Notification')}>
      <SwitchRow
        id={settingEntryAnchor(GAMING_ENTRY.notifications)}
        label={t('Enable notification')}
        configName="poi.notify.enabled"
        defaultValue={true}
        description={
          enabled ? t('Heavily damaged notification is managed by Prophet plugin') : undefined
        }
      />

      <SettingRow
        id={settingEntryAnchor(GAMING_ENTRY.volume)}
        label={t('Volume')}
        description={formatVolume(volume)}
      >
        <VolumeSlider
          disabled={!enabled}
          onChange={handleChangeVolume}
          onRelease={handleReleaseVolume}
          min={0.0}
          max={1.0}
          stepSize={0.05}
          labelRenderer={false}
          value={volume}
        />
      </SettingRow>

      <TypeSwitch type="construction" disabled={!enabled} />

      <TypeSwitch type="expedition" disabled={!enabled} />
      <SettingRow
        id={settingEntryAnchor(GAMING_ENTRY.notifyExpeditionValue)}
        label={t('Notify when expedition returns in')}
        indent
      >
        <IntegerConfig
          clampValueOnBlur
          min={0}
          max={7200}
          configName="poi.notify.expedition.value"
          defaultValue={60}
          disabled={!enabled || !expedition}
        />
        <span className={Classes.TEXT_MUTED}>{t('main:s')}</span>
      </SettingRow>

      <TypeSwitch type="repair" disabled={!enabled} />

      <TypeSwitch type="morale" disabled={!enabled} />
      <SettingRow
        id={settingEntryAnchor(GAMING_ENTRY.notifyMoraleValue)}
        label={t('Notify when morale is greater than')}
        indent
      >
        <IntegerConfig
          clampValueOnBlur
          min={0}
          max={49}
          configName="poi.notify.morale.value"
          defaultValue={49}
          disabled={!enabled || !morale}
        />
      </SettingRow>

      <TypeSwitch type="battleEnd" disabled={!enabled} />
      <SwitchRow
        id={settingEntryAnchor(GAMING_ENTRY.notifyBattleEndBackground)}
        label={t('Notify only when not focused')}
        configName="poi.notify.battleEnd.onlyBackground"
        defaultValue={true}
        disabled={!battleEnd}
        indent
      />
      <SwitchRow
        id={settingEntryAnchor(GAMING_ENTRY.notifyBattleEndMuted)}
        label={t('Notify only when muted')}
        configName="poi.notify.battleEnd.onlyMuted"
        defaultValue={true}
        disabled={!battleEnd}
        indent
      />

      <TypeSwitch type="others" disabled={!enabled} />
    </Section>
  )
}
