import type { RootState } from 'views/redux/reducer-factory'

import { ResizeSensor } from '@blueprintjs/core'
import { debounce } from 'lodash'
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { createSelector } from 'reselect'
import { styled } from 'styled-components'
import { FleetStatHeightScope } from 'views/components/ship-parts/fleet-stat'
import { FleetSwitchBar, FleetSwitchButton } from 'views/components/ship-parts/fleet-switch'
import { ShipDeck, ShipTabContent } from 'views/components/ship-parts/styled-components'
import { getStore } from 'views/create-store'
import { createLayoutUpdateAction } from 'views/redux/actions/layout'
import { createTabSwitchAction } from 'views/redux/actions/ui'
import { getFleetIntent, DEFAULT_FLEET_NAMES } from 'views/utils/game-utils'
import { fleetStateSelectorFactory, memoizeId } from 'views/utils/selectors'

import { LandbaseButton } from '../../../ship-parts/landbase-button'
import { CardWrapper as CardWrapperL } from '../styled-components'
import { PaneBodyMini, LBViewMini } from './mini-ship-pane'

const CardWrapper = styled(CardWrapperL)`
  font-size: 14px;
  height: 100%;
  display: flex;
  flex-direction: column;
`

const FLEET_INDICES = [0, 1, 2, 3] as const

const shipViewSwitchButtonDataSelectorFactory = memoizeId((fleetId: number) =>
  createSelector([fleetStateSelectorFactory(fleetId)], (fleetState) => ({ fleetState })),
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
  const { fleetState } = useSelector((state: RootState) => selector(state))
  return (
    <FleetSwitchButton
      intent={getFleetIntent(fleetState, disabled)}
      onClick={onClick}
      disabled={disabled}
      active={fleetId === activeFleetId}
    >
      {DEFAULT_FLEET_NAMES[fleetId]}
    </FleetSwitchButton>
  )
}

export const MiniShip = ({ editable }: { editable?: boolean }) => {
  const dispatch = useDispatch()
  const airBaseCnt = useSelector((state: RootState) => state.info?.airbase?.length ?? 0)
  const enableTransition = useSelector(
    (state: RootState) => state.config?.poi?.transition?.enable ?? true,
  )
  const fleetCount = useSelector((state: RootState) => state.info?.fleets?.length ?? 4)
  const activeFleetId = useSelector((state: RootState) => state.ui?.activeFleetId ?? 0)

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

  const handleChangeShipView = useCallback(() => {
    dispatch(createTabSwitchAction({ tabInfo: { activeMainTab: 'ship-view' } }))
  }, [dispatch])

  const handleResize = useMemo(
    () =>
      debounce((entries: ResizeObserverEntry[]) => {
        entries.forEach((entry) => {
          const { width, height } = entry.contentRect
          if (
            width !== 0 &&
            height !== 0 &&
            (width !== getStore('layout.minishippane.width') ||
              height !== getStore('layout.minishippane.height'))
          ) {
            dispatch(createLayoutUpdateAction({ minishippane: { width, height } }))
          }
        })
      }, 50),
    [dispatch],
  )

  useEffect(() => {
    return () => handleResize.cancel()
  }, [handleResize])

  return (
    <CardWrapper
      onDoubleClick={handleChangeShipView}
      elevation={editable ? 2 : 0}
      interactive={editable}
    >
      <FleetSwitchBar className="miniship-switch miniship-fleet-switch" $isMini>
        {FLEET_INDICES.map((i) => (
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
          isMini
        />
      </FleetSwitchBar>
      <ResizeSensor onResize={handleResize}>
        <ShipTabContent className="miniship-fleet-content">
          <FleetStatHeightScope>
            {FLEET_INDICES.map((i) => (
              <ShipDeck
                className="ship-deck"
                onTransitionEnd={(e) => e.target === e.currentTarget && handleTransitionEnd(i)}
                key={i}
                transition={enableTransition && (activeFleetId === i || prevFleetId === i)}
                active={activeFleetId === i || prevFleetId === i}
                left={activeFleetId > i}
                right={activeFleetId < i}
              >
                <PaneBodyMini key={i} fleetId={i} />
              </ShipDeck>
            ))}
            <ShipDeck
              className="ship-deck"
              onTransitionEnd={(e) => e.target === e.currentTarget && handleTransitionEnd(4)}
              key={4}
              transition={enableTransition && (activeFleetId === 4 || prevFleetId === 4)}
              active={activeFleetId === 4 || prevFleetId === 4}
              left={activeFleetId > 4}
              right={activeFleetId < 4}
            >
              <LBViewMini />
            </ShipDeck>
          </FleetStatHeightScope>
        </ShipTabContent>
      </ResizeSensor>
    </CardWrapper>
  )
}
