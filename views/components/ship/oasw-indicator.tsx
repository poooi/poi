import { Intent, Tag } from '@blueprintjs/core'
import React, { memo } from 'react'
import { useTranslation } from 'react-i18next'
import { ShipLabel } from 'views/components/ship-parts/styled-components'

import { useShipOASW } from './ship-skills'

interface OASWIndicatorProps {
  shipId: number
}

// the ship's ASW is shown in the ship card (ShipInfoCard)
export const OASWIndicator = memo(({ shipId }: OASWIndicatorProps) => {
  const { t } = useTranslation('main')
  const { eligible } = useShipOASW(shipId)

  return eligible ? (
    <ShipLabel className="ship-skill-indicator ship-oasw" isTag>
      <Tag minimal intent={Intent.PRIMARY}>
        {t('main:OASW')}
      </Tag>
    </ShipLabel>
  ) : null
})
OASWIndicator.displayName = 'OASWIndicator'
