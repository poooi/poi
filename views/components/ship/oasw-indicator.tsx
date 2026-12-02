import type { RootState } from 'views/redux/reducer-factory'

import { Intent, Position, Tag, Tooltip } from '@blueprintjs/core'
import React, { memo, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useSelector } from 'react-redux'
import { createSelector } from 'reselect'
import { ShipLabel } from 'views/components/ship-parts/styled-components'
import { isOASW } from 'views/utils/combat/oasw'
import { shipDataSelectorFactory, shipEquipDataSelectorFactory } from 'views/utils/selectors'

interface OASWIndicatorProps {
  shipId: number
}

export const OASWIndicator = memo(({ shipId }: OASWIndicatorProps) => {
  const { t } = useTranslation('main')
  const selector = useMemo(
    () =>
      createSelector(
        [shipDataSelectorFactory(shipId), shipEquipDataSelectorFactory(shipId)],
        (shipPair, _equips = []) => {
          if (!shipPair) return { asw: 0, eligible: false }
          const [_ship, $ship] = shipPair
          const ship = { ...$ship, ..._ship }
          const equips = _equips
            .filter((e): e is NonNullable<typeof e> => !!(e && e[0] && e[1]))
            .map((e) => {
              const [_e, $e] = e
              return { ...$e, ..._e }
            })
          return {
            asw: ship.api_taisen?.[0] ?? 0,
            eligible: isOASW(ship, equips),
          }
        },
      ),
    [shipId],
  )
  const { asw, eligible } = useSelector((state: RootState) => selector(state))

  return eligible ? (
    <ShipLabel className="ship-skill-indicator ship-oasw" isTag>
      <Tooltip position={Position.TOP} content={t('main:OASW Eligible', { asw })}>
        <Tag minimal intent={Intent.PRIMARY}>
          {t('main:OASW')}
        </Tag>
      </Tooltip>
    </ShipLabel>
  ) : null
})
OASWIndicator.displayName = 'OASWIndicator'
