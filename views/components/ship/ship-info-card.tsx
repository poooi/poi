import type { RootState } from 'views/redux/reducer-factory'

import { PopoverInteractionKind, Tag } from '@blueprintjs/core'
import React, { memo, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useSelector } from 'react-redux'
import { styled } from 'styled-components'
import { MaterialIcon } from 'views/components/etc/icon'
import { MiniSlotitems } from 'views/components/main/parts/mini-ship/mini-slotitems'
import {
  shipRowDataSelectorFactory,
  slotitemsDataSelectorFactory,
} from 'views/components/ship-parts/selector-factories'
import { getShipLabelIntent, useDescribeShipLabel } from 'views/components/ship-parts/statuslabel'
import { AACITable } from 'views/utils/combat/aaci'
import { getSpeedLabel } from 'views/utils/game-utils'
import { resolveTime } from 'views/utils/tools'

import { AACITypeDetail, useShipAACI, useShipAAPB, useShipOASW } from './ship-skills'

// Everything about one ship, in the one card both ship panels show for it. It reads top to bottom
// in a fixed order (who, condition, supply, skills, equipment) and drops what is empty. The row
// already draws the HP, supply and exp bars and the morale pill, so the card gives numbers and
// words only.
const Card = styled.div`
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 240px;
  max-width: 340px;
  font-size: 13px;
  text-align: start;
  white-space: normal;

  .muted {
    opacity: 0.7;
  }

  .material-icon {
    width: 16px;
    height: 16px;
  }
`

const Header = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 12px;
`

const Name = styled.div`
  font-size: 15px;
  font-weight: 600;
`

const SubLine = styled.div`
  display: flex;
  justify-content: space-between;
  gap: 12px;
  font-size: 12px;
`

const Divider = styled.div`
  height: 1px;
  background: currentcolor;
  opacity: 0.15;
`

// label on the left, value on the right, numbers lined up
const StatGrid = styled.div`
  display: grid;
  grid-template-columns: auto auto;
  gap: 4px 16px;
  align-items: center;
  font-variant-numeric: tabular-nums;

  > :nth-child(even) {
    justify-self: end;
  }
`

const SkillGrid = styled.div`
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 6px 10px;
  font-variant-numeric: tabular-nums;
`

const SkillName = styled.span`
  font-weight: 600;
`

// what resupplying it costs
const Cost = styled.span`
  opacity: 0.7;
`

const Labels = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
`

// How both panels open the card. A hover popover, not a tooltip: a tooltip's surface inverts the
// page theme, which would leave the card's theme-aware tags unreadable.
export const SHIP_CARD_POPOVER_PROPS = {
  interactionKind: PopoverInteractionKind.HOVER_TARGET_ONLY,
  hoverOpenDelay: 300,
  hoverCloseDelay: 0,
  autoFocus: false,
  enforceFocus: false,
} as const

// what topping up costs: the missing amount, 15% off past Lv. 99, at least 1
const resupplyCost = (now: number, max: number, level: number) =>
  now < max ? Math.max(1, Math.floor((max - now) * (level > 99 ? 0.85 : 1))) : 0

interface ShipInfoCardProps {
  shipId: number
  /** the mini panel has no slot icons, so its card lists the equipment */
  showEquipment?: boolean
}

export const ShipInfoCard = memo(({ shipId, showEquipment }: ShipInfoCardProps) => {
  const { t } = useTranslation(['main', 'resources'])
  const selector = useMemo(() => shipRowDataSelectorFactory(shipId), [shipId])
  const { ship, $ship, $shipTypes, labelStatus } = useSelector((state: RootState) =>
    selector(state),
  )
  const describeLabel = useDescribeShipLabel()
  const { AACIs, maxShotdown } = useShipAACI(shipId)
  const AAPB = useShipAAPB(shipId)
  const { asw, eligible: OASW } = useShipOASW(shipId)
  // empty slots come through as undefined entries: a ship with none fitted lists nothing
  const equipSelector = useMemo(() => slotitemsDataSelectorFactory(shipId), [shipId])
  const hasEquipment = useSelector(
    (state: RootState) => !!showEquipment && !!equipSelector(state).equipsData?.some(Boolean),
  )

  if (!ship) return null

  const level = ship.api_lv ?? 0
  const [totalExp = 0, nextExp = 0] = ship.api_exp ?? []
  const nowHp = ship.api_nowhp ?? 0
  const maxHp = ship.api_maxhp ?? 1
  const fuel = ship.api_fuel ?? 0
  const ammo = ship.api_bull ?? 0
  const fuelMax = $ship?.api_fuel_max ?? 1
  const ammoMax = $ship?.api_bull_max ?? 1
  const fuelCost = resupplyCost(fuel, fuelMax, level)
  const ammoCost = resupplyCost(ammo, ammoMax, level)
  const repairTime = ship.api_ndock_time ?? 0
  const remodelLevel = $ship?.api_afterlv
  const remodel =
    remodelLevel && level < remodelLevel
      ? t('main:RemodelLv', { remodelLevel })
      : remodelLevel
        ? t('main:RemodelReady')
        : ''
  const shipType = $shipTypes[$ship?.api_stype ?? 0]?.api_name
  const currentShotdown = Math.max(0, ...AACIs.map((id) => AACITable[id]?.fixed ?? 0))
  const hasSkills = AACIs.length > 0 || AAPB > 0 || OASW

  return (
    <Card className="ship-info-card">
      <Header>
        <Name className="ship-info-name">
          {$ship?.api_name ? t(`resources:${$ship.api_name}`, { keySeparator: 'chiba' }) : '??'}
        </Name>
        <span className="muted">{t('main:Lv', { level: level || '??' })}</span>
      </Header>
      <SubLine className="muted">
        <span>
          {shipType ? t(`resources:${shipType}`) : '??'}
          {' · '}
          {t(`main:${getSpeedLabel(ship.api_soku ?? 0)}`)}
        </span>
        {remodel && <span>{remodel}</span>}
      </SubLine>
      {(totalExp > 0 || nextExp > 0) && (
        <SubLine className="muted">
          <span>{nextExp > 0 && t('main:NextExp', { nextExp })}</span>
          <span>{totalExp > 0 && t('main:TotalExp', { exp: totalExp })}</span>
        </SubLine>
      )}
      {!!labelStatus?.length && (
        <Labels>
          {labelStatus.map((label) => (
            <Tag key={label.status} minimal intent={getShipLabelIntent(label.status)}>
              {describeLabel(label)}
            </Tag>
          ))}
        </Labels>
      )}

      <Divider />
      <StatGrid className="ship-info-stats">
        <span className="muted">{t('main:HP')}</span>
        <span>
          {nowHp} / {maxHp}
        </span>
        {repairTime > 0 && (
          <>
            <span className="muted">{t('main:Repair Time')}</span>
            <span>{resolveTime(repairTime / 1000)}</span>
          </>
        )}
        <span className="muted">{t('main:Morale')}</span>
        <span>{ship.api_cond ?? 49}</span>
        <MaterialIcon materialId={1} className="material-icon" />
        <span>
          {fuel} / {fuelMax}
          {fuelCost > 0 && (
            <>
              {' '}
              <Cost>(-{fuelCost})</Cost>
            </>
          )}
        </span>
        <MaterialIcon materialId={2} className="material-icon" />
        <span>
          {ammo} / {ammoMax}
          {ammoCost > 0 && (
            <>
              {' '}
              <Cost>(-{ammoCost})</Cost>
            </>
          )}
        </span>
      </StatGrid>

      {hasSkills && (
        <>
          <Divider />
          <SkillGrid className="ship-info-skills">
            {AACIs.length > 0 && (
              <>
                <SkillName>{t('main:AACI')}</SkillName>
                <div>
                  {AACIs.map((id) => (
                    <AACITypeDetail key={id} id={id} />
                  ))}
                  {currentShotdown < maxShotdown && (
                    <div className="muted">{t('main:Max shot down not reached')}</div>
                  )}
                </div>
              </>
            )}
            {AAPB > 0 && (
              <>
                <SkillName>{t('main:AAPB')}</SkillName>
                <span>{`${AAPB.toFixed(2)}%`}</span>
              </>
            )}
            {OASW && (
              <>
                <SkillName>{t('main:OASW')}</SkillName>
                <span>{t('main:OASW Eligible', { asw })}</span>
              </>
            )}
          </SkillGrid>
        </>
      )}

      {hasEquipment && (
        <>
          <Divider />
          <MiniSlotitems shipId={shipId} />
        </>
      )}
    </Card>
  )
})
ShipInfoCard.displayName = 'ShipInfoCard'
