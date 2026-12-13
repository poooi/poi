import type { RootState } from 'views/redux/reducer-factory'

import { Position, Tooltip } from '@blueprintjs/core'
import React, { memo } from 'react'
import { useTranslation } from 'react-i18next'
import { useSelector } from 'react-redux'
import { CondPill, HpBar, HpText } from 'views/components/ship-parts/gauges'
import { miniShipRowDataSelectorFactory } from 'views/components/ship-parts/selector-factories'
import { useShipContextMenu } from 'views/components/ship-parts/ship-context-menu'
import { StatusLabel } from 'views/components/ship-parts/statuslabel'
import { getStatusStyle } from 'views/utils/game-utils'

import { MiniSlotitems } from './mini-slotitems'
import {
  HPProgress,
  MiniExpBar,
  MiniGradient,
  MiniShipAvatar,
  MiniShipCond,
  MiniShipHP,
  MiniShipItem,
  MiniShipName,
  MiniStatusLabelContainer,
  ShipInfo,
  ShipLvAvatar,
  ShipLvText,
  ShipTile,
  ShipTooltip,
} from './styled-components'

export const MiniShipRow = memo(
  ({
    shipId,
    enableAvatar,
    compact,
  }: {
    shipId: number
    enableAvatar?: boolean
    compact?: boolean
  }) => {
    const { t } = useTranslation(['resources', 'main'])
    const selector = React.useMemo(() => miniShipRowDataSelectorFactory(shipId), [shipId])
    const { ship, $ship, labelStatus, shipAvatarColor } = useSelector((state: RootState) =>
      selector(state),
    )
    const hideShipName = enableAvatar && compact
    const handleContextMenu = useShipContextMenu(ship, $ship)
    if (!ship || !ship.api_id) return <div />
    const labelStatusStyle = getStatusStyle(labelStatus)
    const apiNowhp = ship.api_nowhp ?? 0
    const apiMaxhp = ship.api_maxhp ?? 1
    const hpPercentage = (apiNowhp / apiMaxhp) * 100
    const level = ship.api_lv
    const remodelLevel = $ship?.api_afterlv
    const exp = (ship.api_exp ?? [])[0]
    const nextExp = (ship.api_exp ?? [])[1]
    const remodelString =
      remodelLevel && level < remodelLevel
        ? t('main:RemodelLv', { remodelLevel })
        : remodelLevel
          ? t('main:RemodelReady')
          : ''

    return (
      <ShipTile
        as={Tooltip}
        position={Position.RIGHT_TOP}
        disabled={ship?.api_slot?.[0] === -1 && ship.api_slot_ex <= 0}
        className="ship-tile"
        content={
          <ShipTooltip className="ship-pop">
            <MiniSlotitems shipId={ship.api_id as number} />
          </ShipTooltip>
        }
        fill
      >
        <MiniShipItem
          className="ship-item"
          onContextMenu={handleContextMenu}
          avatar={enableAvatar}
          shipName={!hideShipName}
          data-master-id={ship.api_ship_id as number}
          data-ship-id={ship.api_id as number}
        >
          {enableAvatar && (
            <>
              <MiniShipAvatar
                mstId={$ship?.api_id}
                isDamaged={hpPercentage <= 50}
                useDefaultBG={false}
                useFixedWidth={false}
                height={38}
              />
              <MiniGradient color={shipAvatarColor} />
            </>
          )}
          <MiniExpBar
            className="ship-exp-bar"
            percent={ship.api_exp?.[2] ?? 0}
            $avatar={enableAvatar}
          />
          {hideShipName && (
            <ShipLvAvatar className="ship-lv-avatar">
              {level && t('main:Lv', { level })}
            </ShipLvAvatar>
          )}
          {!hideShipName && (
            <>
              <MiniShipName
                className="ship-name"
                style={enableAvatar ? undefined : labelStatusStyle}
                avatar={enableAvatar}
              >
                {$ship?.api_name
                  ? t(`resources:${$ship.api_name}`, { keySeparator: 'chiba' })
                  : '??'}
              </MiniShipName>
              <ShipLvText
                className="ship-lv-text"
                style={enableAvatar ? undefined : labelStatusStyle}
                avatar={enableAvatar}
              >
                {level && t('main:Lv', { level })}
              </ShipLvText>
            </>
          )}
          <MiniShipHP className="ship-hp" style={labelStatusStyle}>
            <HpText now={apiNowhp} max={apiMaxhp} compact />
          </MiniShipHP>
          <MiniStatusLabelContainer className="status-label">
            <StatusLabel label={labelStatus} />
          </MiniStatusLabelContainer>
          <MiniShipCond>
            <CondPill cond={ship.api_cond} compact />
          </MiniShipCond>
          <HPProgress className="hp-progress" style={labelStatusStyle}>
            <HpBar percent={hpPercentage} />
          </HPProgress>
          <ShipInfo
            as={Tooltip}
            className="ship-info"
            position={Position.TOP_LEFT}
            content={
              hideShipName ? (
                <div className="ship-tooltip-info">
                  <div>{$ship?.api_name ? t(`resources:${$ship.api_name}`) : '??'}</div>
                  <div>{level && t('main:Lv', { level })}</div>
                  {exp > 0 && <div>{t('main:TotalExp', { exp })}</div>}
                  {nextExp > 0 && <div>{t('main:NextExp', { nextExp })}</div>}
                  {remodelString && <div>{remodelString}</div>}
                </div>
              ) : (
                <div>
                  {exp > 0 && <div>{t('main:TotalExp', { exp })}</div>}
                  {nextExp > 0 && <div>{t('main:NextExp', { nextExp })}</div>}
                  {remodelString && <div>{remodelString}</div>}
                </div>
              )
            }
          >
            <div />
          </ShipInfo>
        </MiniShipItem>
      </ShipTile>
    )
  },
)
MiniShipRow.displayName = 'MiniShipRow'
