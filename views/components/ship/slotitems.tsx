import type { RootState } from 'views/redux/reducer-factory'

import { Intent, Position, Tooltip } from '@blueprintjs/core'
import classNames from 'classnames'
import path from 'path'
import React, { memo, useMemo } from 'react'
import FontAwesome from 'react-fontawesome'
import { useTranslation } from 'react-i18next'
import { useSelector } from 'react-redux'
import { SlotitemIcon } from 'views/components/etc/icon'
import {
  landbaseSlotitemsDataSelectorFactory,
  slotitemsDataSelectorFactory,
} from 'views/components/ship-parts/selector-factories'
import {
  ALevel,
  OnSlotMini,
  SlotItemContainer,
  SlotItemLevel,
  SlotItems,
} from 'views/components/ship-parts/styled-components'
import { equipIsAircraft, PlaneCond, PlaneState } from 'views/utils/game-utils'

import { getItemData } from './slotitems-data'

export { slotitemsDataSelectorFactory }

interface SlotitemsProps {
  shipId: number
}

export const Slotitems = memo(({ shipId }: SlotitemsProps) => {
  'use memo'
  const { t } = useTranslation('resources')
  const selector = useMemo(() => slotitemsDataSelectorFactory(shipId), [shipId])
  const { api_maxeq, equipsData, exslotUnlocked } = useSelector((state: RootState) =>
    selector(state),
  )

  return (
    <SlotItems className="slotitems">
      {equipsData?.map((equipData, equipIdx) => {
        const isExslot = equipIdx === equipsData.length - 1
        if (isExslot && !equipData && !exslotUnlocked) {
          return <div key={equipIdx} />
        }
        const [equip, $equip, onslot] = equipData ?? []
        const itemOverlay = equipData && $equip && equip && (
          <div>
            <div>
              {$equip.api_name ? t(`resources:${$equip.api_name}`, { keySeparator: '%%%%' }) : '??'}
              {equip.api_level == null || equip.api_level === 0 ? undefined : (
                <strong style={{ color: '#45A9A5' }}>
                  {' '}
                  <FontAwesome name="star" />
                  {equip.api_level}
                </strong>
              )}
              {equip.api_alv != null && equip.api_alv >= 1 && equip.api_alv <= 7 && (
                <ALevel
                  className="alv-img"
                  src={path.join(
                    'assets',
                    'svg',
                    'reconstructed',
                    'airplane',
                    `alv${equip.api_alv}.svg`,
                  )}
                />
              )}
            </div>
            {getItemData(t, $equip).map((data, propId) => (
              <div key={propId}>{data}</div>
            ))}
          </div>
        )

        const equipIconId = $equip ? $equip.api_type[3] : 0
        // the ex-slot stands apart behind a divider, so it carries no count badge
        const showOnslot = !isExslot && (!equipData || ($equip ? equipIsAircraft($equip) : false))
        const maxOnslot = isExslot ? 0 : (api_maxeq?.[equipIdx] ?? 0)
        const onslotText = isExslot ? '+' : equipData ? `${onslot}` : `${maxOnslot}`
        const improvement = equip?.api_level ?? 0
        const onslotWarning = !!(equipData && onslot != null && onslot < maxOnslot)

        return (
          <Tooltip
            disabled={!itemOverlay || !equipData}
            position={Position.LEFT}
            content={itemOverlay}
            key={equipIdx}
          >
            <SlotItemContainer
              className={classNames('slotitem-container', {
                'with-onslot': showOnslot,
                'without-onslot': !showOnslot,
                empty: !equipData,
                exslot: isExslot,
              })}
              data-onslot={onslotText}
              showOnslot={showOnslot}
              warning={onslotWarning}
            >
              <SlotitemIcon className="slotitem-img" slotitemId={equipIconId} />
              {improvement > 0 && (
                <SlotItemLevel className="slotitem-level">★{improvement}</SlotItemLevel>
              )}
            </SlotItemContainer>
          </Tooltip>
        )
      })}
    </SlotItems>
  )
})
Slotitems.displayName = 'Slotitems'

interface LandbaseSlotitemsProps {
  landbaseId: number
  isMini?: boolean
  className?: string
}

export const LandbaseSlotitems = memo(
  ({ landbaseId, isMini, className }: LandbaseSlotitemsProps) => {
    const { t } = useTranslation('resources')
    const selector = useMemo(() => landbaseSlotitemsDataSelectorFactory(landbaseId), [landbaseId])
    const { api_maxeq, api_cond, api_state, equipsData } = useSelector((state: RootState) =>
      selector(state),
    )

    return (
      <SlotItems className={classNames('slotitems', className)}>
        {equipsData?.map((equipData, equipIdx) => {
          const [equip, $equip, onslot] = equipData ?? []
          const equipIconId = $equip ? $equip.api_type[3] : 0
          const showOnslot = !equipData || ($equip ? equipIsAircraft($equip) : false)
          const maxOnslot = api_maxeq[equipIdx] ?? 0
          const onslotWarning = !!(equipData && onslot != null && onslot < maxOnslot)
          const onslotText = equipData ? onslot : maxOnslot
          const iconStyle: React.CSSProperties = {
            opacity: api_state[equipIdx] === PlaneState.Relocating ? 0.5 : undefined,
            filter:
              (api_cond[equipIdx] ?? 0) > PlaneCond.Normal
                ? `drop-shadow(0px 0px 4px ${
                    api_cond[equipIdx] === PlaneCond.Tired ? '#FB8C00' : '#E53935'
                  })`
                : undefined,
          }
          const itemOverlay = equipData && $equip && equip && (
            <div>
              <div style={{ display: 'flex', alignItems: 'center' }}>
                {$equip.api_name
                  ? t(`resources:${$equip.api_name}`, { keySeparator: 'chiba' })
                  : '??'}
                {(equip.api_level ?? 0) > 0 && (
                  <strong style={{ color: '#45A9A5' }}>
                    {' '}
                    <FontAwesome name="star" />
                    {equip.api_level}
                  </strong>
                )}
                {equip.api_alv != null && equip.api_alv >= 1 && equip.api_alv <= 7 && (
                  <ALevel
                    className="alv-img"
                    src={path.join(
                      'assets',
                      'svg',
                      'reconstructed',
                      'airplane',
                      `alv${equip.api_alv}.svg`,
                    )}
                  />
                )}
                {isMini && (
                  <OnSlotMini
                    className="slotitem-onslot-mini"
                    intent={onslotWarning ? Intent.WARNING : Intent.NONE}
                    minimal
                    hide={!showOnslot || api_state[equipIdx] !== PlaneState.Ready}
                  >
                    {onslotText}
                  </OnSlotMini>
                )}
                <FontAwesome name="dot-circle-o" /> {$equip.api_distance}
              </div>
              {getItemData(t, $equip).map((data, propId) => (
                <div key={propId}>{data}</div>
              ))}
            </div>
          )

          return (
            <Tooltip
              disabled={!itemOverlay || !equipData}
              position={Position.BOTTOM}
              content={itemOverlay}
              key={equipIdx}
            >
              <SlotItemContainer
                className="slotitem-container"
                data-onslot={onslotText}
                style={iconStyle}
                showOnslot={showOnslot}
                warning={onslotWarning}
              >
                <SlotitemIcon className="slotitem-img" slotitemId={equipIconId} />
              </SlotItemContainer>
            </Tooltip>
          )
        })}
      </SlotItems>
    )
  },
)
LandbaseSlotitems.displayName = 'LandbaseSlotitems'
