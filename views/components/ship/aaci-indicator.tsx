import { Intent, Tag } from '@blueprintjs/core'
import React, { memo } from 'react'
import { useTranslation } from 'react-i18next'
import { ShipLabel } from 'views/components/ship-parts/styled-components'

import { useShipAACI } from './ship-skills'

interface AACIIndicatorProps {
  shipId: number
}

// the AACI kinds themselves are listed in the ship card (ShipInfoCard)
export const AACIIndicator = memo(({ shipId }: AACIIndicatorProps) => {
  const { t } = useTranslation('main')
  const { AACIs } = useShipAACI(shipId)

  if (!AACIs.length) return null

  return (
    <ShipLabel className="ship-skill-indicator ship-aaci" isTag>
      <Tag minimal intent={Intent.WARNING}>
        {t('main:AACI')}
      </Tag>
    </ShipLabel>
  )
})
AACIIndicator.displayName = 'AACIIndicator'
