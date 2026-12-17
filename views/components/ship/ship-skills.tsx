import type { RootState } from 'views/redux/reducer-factory'

import { isFinite } from 'lodash'
import React, { useMemo } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { useSelector } from 'react-redux'
import { createSelector } from 'reselect'
import i18next from 'views/env-parts/i18next'
import { AACITable, getShipAACIs, getShipAllAACIs } from 'views/utils/combat/aaci'
import { getShipAAPB } from 'views/utils/combat/aapb'
import { isOASW } from 'views/utils/combat/oasw'
import { shipDataSelectorFactory, shipEquipDataSelectorFactory } from 'views/utils/selectors'

// the ship merged with its master data, and its equipment likewise, as the combat utils take them
const shipAndEquipsSelectorFactory = (shipId: number) =>
  createSelector(
    [shipDataSelectorFactory(shipId), shipEquipDataSelectorFactory(shipId)],
    (shipPair, _equips = []) => {
      if (!shipPair) return null
      const [_ship, $ship] = shipPair
      const equips = _equips
        .filter((e): e is NonNullable<typeof e> => !!(e && e[0] && e[1]))
        .map(([_e, $e]) => ({ ...$e, ..._e }))
      return { ship: { ...$ship, ..._ship }, equips }
    },
  )

const NO_AACI = { AACIs: [] as number[], maxShotdown: 0 }

/** The AACI kinds the ship can trigger now, and the most any of its kinds could shoot down. */
export const useShipAACI = (shipId: number) => {
  const selector = useMemo(
    () =>
      createSelector([shipAndEquipsSelectorFactory(shipId)], (data) => {
        if (!data) return NO_AACI
        const all = getShipAllAACIs(data.ship)
        return {
          AACIs: getShipAACIs(data.ship, data.equips),
          maxShotdown: Math.max(...all.map((id) => AACITable[id]?.fixed ?? 0)),
        }
      }),
    [shipId],
  )
  return useSelector((state: RootState) => selector(state))
}

/** The anti-air propellant barrage rate in percent, or 0 when the ship has none. */
export const useShipAAPB = (shipId: number) => {
  const selector = useMemo(
    () =>
      createSelector([shipAndEquipsSelectorFactory(shipId)], (data) => {
        const rate = data ? getShipAAPB(data.ship, data.equips) : 0
        return isFinite(rate) && rate > 0 ? rate : 0
      }),
    [shipId],
  )
  return useSelector((state: RootState) => selector(state))
}

/** Whether the ship can open with anti-submarine warfare, and its ASW. */
export const useShipOASW = (shipId: number) => {
  const selector = useMemo(
    () =>
      createSelector([shipAndEquipsSelectorFactory(shipId)], (data) => ({
        asw: data?.ship.api_taisen?.[0] ?? 0,
        eligible: data ? isOASW(data.ship, data.equips) : false,
      })),
    [shipId],
  )
  return useSelector(
    (state: RootState) => selector(state),
    (a, b) => a.asw === b.asw && a.eligible === b.eligible,
  )
}

const getAvailableTranslation = (str: string) =>
  i18next.exists(`main:${str}`) ? (
    <Trans>main:{str}</Trans>
  ) : i18next.exists(`resources:${str}`) ? (
    <Trans>resources:{str}</Trans>
  ) : (
    str
  )

/** One AACI kind: its number and the equipment it needs, then what it shoots down. */
export const AACITypeDetail = ({ id }: { id: number }) => {
  const { t } = useTranslation('main')
  const names = AACITable[id]?.name ?? []
  return (
    <>
      <div className="aaci-type">
        <span>{t('main:AACIType', { count: id })}</span>
        {names.map((n, i) => (
          <React.Fragment key={i}>
            {i === 0 ? ' - ' : ' / '}
            {getAvailableTranslation(n)}
          </React.Fragment>
        ))}
      </div>
      <div className="aaci-effect muted">
        <span>{t('main:Shot down', { count: AACITable[id]?.fixed ?? 0 })}</span>
        {' · '}
        <span>{t('main:Modifier', { count: AACITable[id]?.modifier ?? 0 })}</span>
      </div>
    </>
  )
}
