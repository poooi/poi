import type { RootState } from 'views/redux/reducer-factory'

import { Intent, Tag } from '@blueprintjs/core'
import React, { memo } from 'react'
import { useTranslation } from 'react-i18next'
import { useSelector } from 'react-redux'
import { CondPill, HpBar, HpText, SupplyBar } from 'views/components/ship-parts/gauges'
import { useShipContextMenu } from 'views/components/ship-parts/ship-context-menu'
import { StatusLabel } from 'views/components/ship-parts/statuslabel'
import {
  Gradient,
  ShipAvatar,
  ShipBasic,
  ShipCardZone,
  ShipExpBar,
  ShipFB,
  ShipHP,
  ShipHPProgress,
  ShipIndicators,
  ShipItem,
  ShipLabel,
  ShipName,
  ShipSlot,
  ShipSubText,
  StatusLabelContainer,
  ShipStatusContainer,
} from 'views/components/ship-parts/styled-components'
import { getSpeedLabel, getStatusStyle } from 'views/utils/game-utils'

import { shipRowDataSelectorFactory } from '../ship-parts/selector-factories'
import { AACIIndicator } from './aaci-indicator'
import { AAPBIndicator } from './aapb-indicator'
import { OASWIndicator } from './oasw-indicator'
import { SHIP_CARD_POPOVER_PROPS, ShipInfoCard } from './ship-info-card'
import { Slotitems } from './slotitems'

interface ShipRowProps {
  shipId: number
  enableAvatar?: boolean
  compact?: boolean
  showSpAttackLabel?: boolean
}

export const ShipRow = memo(
  ({ shipId, enableAvatar, compact, showSpAttackLabel }: ShipRowProps) => {
    'use memo'
    const { t } = useTranslation(['main', 'resources'])
    const selector = React.useMemo(() => shipRowDataSelectorFactory(shipId), [shipId])
    const { ship, $ship, $shipTypes, labelStatus, shipAvatarColor } = useSelector(
      (state: RootState) => selector(state),
    )
    const hideShipName = enableAvatar && compact
    const handleContextMenu = useShipContextMenu(ship, $ship)
    const labelStatusStyle = getStatusStyle(labelStatus)
    const shipMstId = $ship?.api_id ?? -1
    const apiNowhp = ship?.api_nowhp ?? 0
    const apiMaxhp = ship?.api_maxhp ?? 1
    const apiFuel = ship?.api_fuel ?? 0
    const apiBull = ship?.api_bull ?? 0
    const apiFuelMax = $ship?.api_fuel_max ?? 1
    const apiBullMax = $ship?.api_bull_max ?? 1
    const apiLv = ship?.api_lv ?? 0
    const apiCond = ship?.api_cond ?? 49
    const apiSoku = ship?.api_soku ?? 0
    const apiStype = $ship?.api_stype ?? 0
    const apiExp = ship?.api_exp ?? []
    const apiName = $ship?.api_name ?? '??'
    const hpPercentage = (apiNowhp / apiMaxhp) * 100
    const fuelPercentage = (apiFuel / apiFuelMax) * 100
    const ammoPercentage = (apiBull / apiBullMax) * 100

    const shipBasicContent = (
      <>
        <span className="ship-lv">{t('main:Lv', { level: apiLv || '??' })}</span>
        <ShipLabel className="ship-type">
          {$shipTypes[apiStype]?.api_name ? t(`resources:${$shipTypes[apiStype].api_name}`) : '??'}
        </ShipLabel>
      </>
    )
    const shipIndicatorsContent = (
      <>
        <ShipLabel className="ship-speed">{t(`main:${getSpeedLabel(apiSoku)}`)}</ShipLabel>
        <AACIIndicator shipId={shipId} />
        <AAPBIndicator shipId={shipId} />
        <OASWIndicator shipId={shipId} />
        {showSpAttackLabel && (
          <ShipLabel className="ship-skill-indicator ship-sp-attack" isTag>
            <Tag minimal intent={Intent.DANGER}>
              {t('main:Special Attack')}
            </Tag>
          </ShipLabel>
        )}
      </>
    )

    return (
      <ShipItem
        className="ship-item"
        onContextMenu={handleContextMenu}
        data-master-id={$ship?.api_id}
        data-ship-id={shipId}
        avatar={enableAvatar}
        shipName={!hideShipName}
      >
        {enableAvatar && (
          <>
            <ShipAvatar
              mstId={shipMstId}
              isDamaged={hpPercentage <= 50}
              height={58}
              useDefaultBG={false}
              useFixedWidth={false}
            />
            <Gradient color={shipAvatarColor} />
          </>
        )}

        <ShipExpBar className="ship-exp-bar" percent={apiExp[2] ?? 0} $avatar={enableAvatar} />

        {!hideShipName && (
          <ShipBasic className="ship-basic" avatar={enableAvatar}>
            {shipBasicContent}
            {!enableAvatar && shipIndicatorsContent}
          </ShipBasic>
        )}

        {enableAvatar && (
          <ShipIndicators className="ship-basic">
            {hideShipName && shipBasicContent}
            {shipIndicatorsContent}
          </ShipIndicators>
        )}

        {!hideShipName && (
          <>
            <ShipName className="ship-name" avatar={enableAvatar}>
              {apiName ? t(`resources:${apiName}`, { keySeparator: 'chiba' }) : '??'}
            </ShipName>
            <ShipSubText className="ship-exp" avatar={enableAvatar}>
              {t('main:NextExp', { nextExp: apiExp[1] })}
            </ShipSubText>
          </>
        )}

        <ShipHP className="ship-hp" style={labelStatusStyle}>
          <HpText now={apiNowhp} max={apiMaxhp} />
        </ShipHP>

        <StatusLabelContainer className="status-label">
          <StatusLabel label={labelStatus} tooltip={false} />
        </StatusLabelContainer>

        <ShipStatusContainer className="status-cond" style={labelStatusStyle}>
          <CondPill cond={apiCond} />
        </ShipStatusContainer>

        <ShipHPProgress className="hp-progress" style={labelStatusStyle}>
          <HpBar percent={hpPercentage} />
        </ShipHPProgress>

        {/* one hover zone over everything but the slots opens the ship card; each slot
              keeps its own equipment card */}
        <ShipCardZone
          className="ship-card-zone"
          {...SHIP_CARD_POPOVER_PROPS}
          placement="top-start"
          content={<ShipInfoCard shipId={shipId} />}
        >
          <div />
        </ShipCardZone>

        <ShipFB className="ship-fb" style={labelStatusStyle}>
          <span className="ship-fb-item">
            <SupplyBar percent={fuelPercentage} />
          </span>
          <span className="ship-fb-item">
            <SupplyBar percent={ammoPercentage} />
          </span>
        </ShipFB>

        <ShipSlot className="ship-slot" style={labelStatusStyle}>
          <Slotitems shipId={shipId} />
        </ShipSlot>
      </ShipItem>
    )
  },
)
ShipRow.displayName = 'ShipRow'
