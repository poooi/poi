import { Button, Slider } from '@blueprintjs/core'
import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { styled } from 'styled-components'
import { SettingRow } from 'views/components/settings/components/setting-row'
import { useConfig } from 'views/components/settings/components/use-config'

import { settingEntryAnchor } from '../schema-types'
import { DISPLAY_ENTRY } from './schema'

/* the value is read out in the description, so the slider needs no tick labels and fits 360px */
const ZoomSlider = styled(Slider)`
  width: 150px;
  min-width: 0;
  margin: 0 8px;
`

const DEFAULT_ZOOM = 1
const formatZoom = (value: number) => `${Math.round(value * 100)}%`

/** Interface zoom, saved when the slider is released; Reset returns to 100%. */
export const ZoomRow = () => {
  const { t } = useTranslation('setting')
  const storedZoom = useConfig('poi.appearance.zoom', DEFAULT_ZOOM)
  const [zoomLevel, setZoomLevel] = useState(storedZoom)

  const handleChangeZoomLevel = (value: number) => {
    setZoomLevel(Math.round(value * 100) / 100)
  }

  const handleSaveZoomLevel = () => {
    config.set('poi.appearance.zoom', zoomLevel)
  }

  const handleReset = () => {
    setZoomLevel(DEFAULT_ZOOM)
    config.set('poi.appearance.zoom', DEFAULT_ZOOM)
  }

  return (
    <SettingRow
      id={settingEntryAnchor(DISPLAY_ENTRY.zoom)}
      label={t('Zoom')}
      description={formatZoom(zoomLevel)}
    >
      <ZoomSlider
        onChange={handleChangeZoomLevel}
        onRelease={handleSaveZoomLevel}
        min={0.5}
        max={4.0}
        stepSize={0.05}
        labelRenderer={false}
        value={zoomLevel}
      />
      <Button variant="minimal" disabled={zoomLevel === DEFAULT_ZOOM} onClick={handleReset}>
        {t('Reset')}
      </Button>
    </SettingRow>
  )
}
