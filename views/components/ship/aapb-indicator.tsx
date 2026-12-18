import { Intent, Tag } from '@blueprintjs/core'
import React, { memo } from 'react'
import { useTranslation } from 'react-i18next'
import { ShipLabel } from 'views/components/ship-parts/styled-components'

import { useShipAAPB } from './ship-skills'

interface AAPBIndicatorProps {
  shipId: number
}

// the rate is shown in the ship card (ShipInfoCard)
export const AAPBIndicator = memo(({ shipId }: AAPBIndicatorProps) => {
  const { t } = useTranslation('main')
  const AAPB = useShipAAPB(shipId)

  return AAPB > 0 ? (
    <ShipLabel className="ship-skill-indicator ship-aapb" isTag>
      <Tag minimal intent={Intent.WARNING}>
        {t('main:AAPB')}
      </Tag>
    </ShipLabel>
  ) : null
})
AAPBIndicator.displayName = 'AAPBIndicator'
