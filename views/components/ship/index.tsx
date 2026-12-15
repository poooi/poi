import type { FC } from 'react'
import type { RootState } from 'views/redux/reducer-factory'

import { ResizeSensor } from '@blueprintjs/core'
import { debounce, times } from 'lodash'
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react'
import FontAwesome from 'react-fontawesome'
import { Trans, useTranslation } from 'react-i18next'
import { useDispatch, useSelector } from 'react-redux'
import { createSelector } from 'reselect'
import { FleetStat, FleetStatHeightScope } from 'views/components/ship-parts/fleet-stat'
import { FleetSwitchBar, FleetSwitchButton } from 'views/components/ship-parts/fleet-switch'
import { ShipContextMenuHint } from 'views/components/ship-parts/ship-context-menu'
import {
  AirbaseArea,
  ShipCard,
  ShipDeck,
  ShipDetails,
  ShipTabContent,
  ShipWrapper,
} from 'views/components/ship-parts/styled-components'
import { getStore } from 'views/create-store'
import { createLayoutUpdateAction } from 'views/redux/actions/layout'
import { createTabSwitchAction } from 'views/redux/actions/ui'
import { isSpAttackAvailable } from 'views/utils/combat/sp-attack'
import { DEFAULT_FLEET_NAMES, getFleetIntent } from 'views/utils/game-utils'
import {
  airbaseAreaIdsSelector,
  fleetNameSelectorFactory,
  fleetShipsDataWithEscapeSelectorFactory,
  fleetShipsIdSelectorFactory,
  fleetStateSelectorFactory,
  mapareasSelector,
  memoizeId,
} from 'views/utils/selectors'

import { LandbaseButton } from '../ship-parts/landbase-button'
import { SquardRow } from './lbac-view'
import { ShipRow } from './ship-item'

const shipRowWidthSelector = (state: RootState) => state.layout?.shippane?.width ?? 450

const shipViewSwitchButtonDataSelectorFactory = memoizeId((fleetId: number) =>
  createSelector(
    [fleetNameSelectorFactory(fleetId), fleetStateSelectorFactory(fleetId)],
    (fleetName, fleetState) => ({ fleetState, fleetName }),
  ),
)

const ShipViewSwitchButton = ({
  fleetId,
  activeFleetId,
  onClick,
  disabled,
}: {
  fleetId: number
  activeFleetId: number
  onClick: () => void
  disabled: boolean
}) => {
  const selector = React.useMemo(() => shipViewSwitchButtonDataSelectorFactory(fleetId), [fleetId])
  const { fleetName, fleetState } = useSelector((state: RootState) => selector(state))
  return (
    <FleetSwitchButton
      intent={getFleetIntent(fleetState, disabled)}
      onClick={onClick}
      disabled={disabled}
      active={fleetId === activeFleetId}
      title={fleetName || DEFAULT_FLEET_NAMES[fleetId]}
    >
      {fleetName || DEFAULT_FLEET_NAMES[fleetId]}
    </FleetSwitchButton>
  )
}

const fleetShipViewDataSelectorFactory = memoizeId((fleetId: number) =>
  createSelector(
    [
      fleetShipsIdSelectorFactory(fleetId),
      fleetShipsDataWithEscapeSelectorFactory(fleetId),
      (state: RootState) => state?.sortie?.spAttackCount,
      (state: RootState) => state?.info?.useitems?.[95]?.api_count,
      (state: RootState) => state?.sortie?.combinedFlag,
    ],
    (shipsId, shipsData, spAttackCount, submarineSupplyCount, combinedFlag) => ({
      shipsId,
      isSpAttack: isSpAttackAvailable(
        (shipsData ?? []).map(([ship, $ship]) => ({ ...$ship, ...ship })),
        {
          spAttackCount: spAttackCount ?? {},
          submarineSupplyCount: submarineSupplyCount ?? 0,
          combinedFlag: combinedFlag != null ? Boolean(combinedFlag) : undefined,
          fleetId,
        },
      ),
    }),
  ),
)

const FleetShipView = ({
  fleetId,
  enableAvatar,
  width,
}: {
  fleetId: number
  enableAvatar: boolean
  width: number
}) => {
  const selector = React.useMemo(() => fleetShipViewDataSelectorFactory(fleetId), [fleetId])
  const { shipsId, isSpAttack } = useSelector((state: RootState) => selector(state))
  return (
    <>
      <FleetStat fleetId={fleetId} isMini={false} />
      <ShipContextMenuHint />
      <ShipDetails className="ship-details">
        {(shipsId ?? []).map((shipId, i) => (
          <ShipRow
            key={shipId}
            shipId={shipId}
            enableAvatar={enableAvatar}
            compact={width < 540}
            showSpAttackLabel={i === 0 && isSpAttack}
          />
        ))}
      </ShipDetails>
    </>
  )
}

const LBView = ({ enableAvatar, width }: { enableAvatar: boolean; width: number }) => {
  const { t } = useTranslation('resources')
  const areaIds = useSelector(airbaseAreaIdsSelector)
  const mapareas = useSelector(mapareasSelector)
  return (
    <ShipDetails className="ship-details">
      {areaIds.map(
        (id, i) =>
          id != null &&
          mapareas[id] != null &&
          (id === areaIds[i - 1] ? (
            <SquardRow key={i} squardId={i} enableAvatar={enableAvatar} compact={width < 480} />
          ) : (
            <React.Fragment key={i}>
              <AirbaseArea className="airbase-area">
                [{id}] {mapareas[id] ? t(`resources:${mapareas[id].api_name}`) : ''}
              </AirbaseArea>
              <SquardRow squardId={i} enableAvatar={enableAvatar} compact={width < 480} />
            </React.Fragment>
          )),
      )}
    </ShipDetails>
  )
}

const ShipView: FC = () => {
  const dispatch = useDispatch()
  const enableTransition = useSelector(
    (state: RootState) => state.config?.poi?.transition?.enable ?? true,
  )
  const fleetCount = useSelector((state: RootState) => state.info?.fleets?.length ?? 4)
  const activeFleetId = useSelector((state: RootState) => state.ui?.activeFleetId ?? 0)
  const airBaseCnt = useSelector((state: RootState) => state.info?.airbase?.length ?? 0)
  const enableAvatar = useSelector(
    (state: RootState) => state.config?.poi?.appearance?.avatar ?? true,
  )
  const width = useSelector(shipRowWidthSelector)

  const [lastFleetId, setLastFleetId] = useState<number | null>(null)
  // With transitions off no deck transition ever ends to clear it, so ignore it outright
  const prevFleetId = enableTransition ? lastFleetId : null

  useLayoutEffect(() => {
    return () => {
      setLastFleetId(activeFleetId)
    }
  }, [activeFleetId])

  const handleTransitionEnd = (i: number) =>
    requestAnimationFrame(() => {
      if (i === prevFleetId) {
        setLastFleetId(null)
      }
    })

  const handleClick = useCallback(
    (idx: number) => {
      if (idx !== activeFleetId) {
        dispatch(createTabSwitchAction({ tabInfo: { activeFleetId: idx } }))
      }
    },
    [dispatch, activeFleetId],
  )

  const changeMainView = useCallback(() => {
    dispatch(createTabSwitchAction({ tabInfo: { activeMainTab: 'main-view' } }))
  }, [dispatch])

  const handleResize = useMemo(
    () =>
      debounce((entries: ResizeObserverEntry[]) => {
        entries.forEach((entry) => {
          const { width: w, height: h } = entry.contentRect
          if (
            w !== 0 &&
            h !== 0 &&
            (w !== getStore('layout.shippane.width') || h !== getStore('layout.shippane.height'))
          ) {
            dispatch(createLayoutUpdateAction({ shippane: { width: w, height: h } }))
          }
        })
      }, 50),
    [dispatch],
  )

  useEffect(() => {
    return () => handleResize.cancel()
  }, [handleResize])

  return (
    <ShipWrapper className="ship-wrapper">
      <ShipCard onDoubleClick={changeMainView} className="ship-card">
        <FleetSwitchBar className="div-row fleet-name-button-container fleet-name-button">
          {times(4).map((i) => (
            <ShipViewSwitchButton
              key={i}
              fleetId={i}
              disabled={i + 1 > fleetCount}
              onClick={() => handleClick(i)}
              activeFleetId={activeFleetId}
            />
          ))}
          <LandbaseButton
            key={4}
            fleetId={4}
            disabled={airBaseCnt === 0}
            onClick={() => handleClick(4)}
            activeFleetId={activeFleetId}
            isMini={false}
          />
        </FleetSwitchBar>
        <ResizeSensor onResize={handleResize}>
          <ShipTabContent className="ship-tab-container ship-tab-content">
            <FleetStatHeightScope>
              {times(4).map((i) => (
                <ShipDeck
                  className="ship-deck"
                  onTransitionEnd={(e) => e.target === e.currentTarget && handleTransitionEnd(i)}
                  key={i}
                  transition={enableTransition && (activeFleetId === i || prevFleetId === i)}
                  active={activeFleetId === i || prevFleetId === i}
                  left={activeFleetId > i}
                  right={activeFleetId < i}
                >
                  <FleetShipView fleetId={i} enableAvatar={enableAvatar} width={width} />
                </ShipDeck>
              ))}
              <ShipDeck
                className="ship-deck ship-lbac"
                onTransitionEnd={(e) => e.target === e.currentTarget && handleTransitionEnd(4)}
                key={4}
                transition={enableTransition && (activeFleetId === 4 || prevFleetId === 4)}
                active={activeFleetId === 4 || prevFleetId === 4}
                left={activeFleetId > 4}
                right={activeFleetId < 4}
              >
                <LBView enableAvatar={enableAvatar} width={width} />
              </ShipDeck>
            </FleetStatHeightScope>
          </ShipTabContent>
        </ResizeSensor>
      </ShipCard>
    </ShipWrapper>
  )
}

export const reactClass = ShipView

export const name = 'ship-view'

export const displayName = (
  <span>
    <Trans>main:Fleet</Trans>
  </span>
)

export const icon = <FontAwesome key={0} name="bars" />
