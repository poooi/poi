import { Slider } from '@blueprintjs/core'
import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { styled } from 'styled-components'

import { SettingRow, SwitchRow } from '../components/setting-row'
import { useConfig } from '../components/use-config'

const FpsSlider = styled(Slider)`
  width: 180px;
  margin-right: 8px;
`

const handleChangeLimit = (value: number) => {
  config.set('poi.misc.limitFps.value', value)
}

/**
 * "Limit max FPS" switch with its value slider indented beneath it.
 * Not mounted: nothing reads poi.misc.limitFps yet, so the control would have no effect.
 */
export const LimitFps = () => {
  const { t } = useTranslation('setting')
  const storedValue = useConfig('poi.misc.limitFps.value', 60)
  const enabled = useConfig('poi.misc.limitFps.enabled', false)
  const [fps, setFps] = useState(storedValue)

  return (
    <>
      <SwitchRow
        label={t('Limit max FPS')}
        configName="poi.misc.limitFps.enabled"
        defaultValue={false}
      />
      <SettingRow label={t('Limit')} indent>
        <FpsSlider
          disabled={!enabled}
          onChange={(v) => setFps(v)}
          onRelease={handleChangeLimit}
          min={30}
          max={120}
          stepSize={5}
          value={fps}
          labelStepSize={30}
        />
      </SettingRow>
    </>
  )
}
