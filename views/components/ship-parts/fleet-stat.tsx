import type { RootState } from 'views/redux/reducer-factory'
import type { CountdownNotifyOptions } from 'views/utils/notifiers'
import type { ShipData } from 'views/utils/selectors'

import { Classes, Colors, Icon, Position, Tooltip } from '@blueprintjs/core'
import path from 'path'
import React, {
  createContext,
  memo,
  useCallback,
  useContext,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'
import { useSelector } from 'react-redux'
import { createSelector } from 'reselect'
import { styled } from 'styled-components'
import {
  InfoTooltip,
  InfoTooltipEntry,
  InfoTooltipItem,
} from 'views/components/etc/styled-components'
import { CountdownTimer } from 'views/components/main/parts/countdown-timer'
import { getStore } from 'views/create-store'
import { ROOT } from 'views/env'
import i18next from 'views/env-parts/i18next'
import { recoveryEndTime } from 'views/redux/timers/cond'
import {
  getFleetSpeed,
  getSaku33,
  getCombinedSaku33,
  getSpeedLabel,
  getTyku,
} from 'views/utils/game-utils'
import { CountdownNotifier } from 'views/utils/notifiers'
import {
  basicSelector,
  condTickSelector,
  configSelector,
  fleetExpeditionSelectorFactory,
  fleetInBattleSelectorFactory,
  fleetInExpeditionSelectorFactory,
  fleetNameSelectorFactory,
  fleetShipsDataSelectorFactory,
  fleetShipsDataWithEscapeSelectorFactory,
  fleetShipsEquipDataWithEscapeSelectorFactory,
  memoizeId,
  fleetSlotCountSelectorFactory,
  miscSelector,
} from 'views/utils/selectors'

const isActive = () =>
  ['ship-view', 'main-view'].includes(String(getStore('ui.activeMainTab') ?? ''))

const FleetStats = styled.div`
  white-space: nowrap;
  margin-top: 5px;
  text-align: center;
  width: 100%;
  flex-shrink: 0;
`

interface FleetStatHeightContextValue {
  minHeight: number
  report: (key: string, height: number | null) => void
}

const FleetStatHeightContext = createContext<FleetStatHeightContextValue | null>(null)

/**
 * Fleet decks are stacked on top of each other, so each deck's ship list starts wherever its
 * own stat bar ends. The bar wraps differently per fleet (the combined fleet tag, the fighter
 * power range), so every bar inside this scope is held to the tallest one's height, and the
 * ship list starts at the same spot on every fleet tab.
 */
export const FleetStatHeightScope = ({ children }: { children: React.ReactNode }) => {
  const [heights, setHeights] = useState<Record<string, number>>({})
  const report = useCallback((key: string, height: number | null) => {
    setHeights((prev) => {
      if (height == null) {
        if (!(key in prev)) return prev
        const rest = { ...prev }
        delete rest[key]
        return rest
      }
      return prev[key] === height ? prev : { ...prev, [key]: height }
    })
  }, [])
  const minHeight = Math.max(0, ...Object.values(heights))
  const value = useMemo(() => ({ minHeight, report }), [minHeight, report])
  return <FleetStatHeightContext.Provider value={value}>{children}</FleetStatHeightContext.Provider>
}

// reports the content's natural height to the scope and takes back the tallest one
const useSharedHeight = <T extends HTMLElement>() => {
  const scope = useContext(FleetStatHeightContext)
  const report = scope?.report
  const key = useId()
  // a callback ref, so the observer follows a new node when the layout switches (mini ↔ full)
  const [el, ref] = useState<T | null>(null)
  useLayoutEffect(() => {
    if (!el || !report) return
    const update = () => {
      const height = el.getBoundingClientRect().height
      // an element that has not been laid out yet has nothing to share
      if (height > 0) report(key, height)
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(el)
    return () => {
      observer.disconnect()
      report(key, null)
    }
  }, [el, key, report])
  return { ref, minHeight: scope?.minHeight }
}

// the full layout: a line of fleet totals, then the resting/expedition timer and alerts
const StatLines = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 0 4px;
  font-size: 12px;
  text-align: left;
  color: ${Colors.GRAY1};

  .${Classes.DARK} & {
    color: ${Colors.GRAY4};
  }
`

const StatLine = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 2px 14px;
`

// the mini layout keeps everything on one line, in the smaller panel's font size
const MiniStatLine = styled(StatLine)`
  column-gap: 10px;
  padding: 0 2px;
  font-size: 11px;
  text-align: left;
  color: ${Colors.GRAY1};

  .${Classes.DARK} & {
    color: ${Colors.GRAY4};
  }
`

const StatValue = styled.b`
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: ${Colors.DARK_GRAY1};

  .${Classes.DARK} & {
    color: ${Colors.LIGHT_GRAY5};
  }
`

// one tag for the whole line: every total after it covers the combined fleet
const CombinedTag = styled.span`
  padding: 0 6px;
  border-radius: 4px;
  font-weight: 500;
  background: rgb(76 144 240 / 0.16);
  color: ${Colors.BLUE2};

  .${Classes.DARK} & {
    color: ${Colors.BLUE5};
  }
`

const MiniDamageAlert = styled.span`
  margin-left: auto;
  font-weight: 500;
  color: ${Colors.RED2};

  .${Classes.DARK} & {
    color: ${Colors.RED5};
  }
`

const DamageAlert = styled.span`
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 6px;

  /* no vertical padding: the pill must not be taller than the text line around it */
  padding: 0 8px;
  border-radius: 999px;
  font-weight: 500;
  background: rgb(231 106 110 / 0.16);
  color: ${Colors.RED2};

  .${Classes.DARK} & {
    color: ${Colors.RED5};
  }
`

const ReconTile = styled.span`
  font-size: 110%;
  font-weight: bold;
  text-align: left;

  &:not(:first-child) {
    margin-top: 0.5em;
  }
`

const Item = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <span className="fleet-stat-item">
    {label} <StatValue className="fleet-stat-value">{children}</StatValue>
  </span>
)

const tykuText = ({ min, max }: { min: number; max: number }) =>
  max === min ? `${min}` : `${min}+`

// the full layout has room for the whole proficiency range
const tykuRangeText = ({ min, max }: { min: number; max: number }) =>
  max === min ? `${min}` : `${min} ~ ${max}`

// HP at or below a quarter of max, the game's heavy damage threshold
const isHeavilyDamaged = (shipData: ShipData | undefined) => {
  const now = shipData?.[0]?.api_nowhp ?? 0
  const max = shipData?.[0]?.api_maxhp ?? 0
  return max > 0 && now > 0 && now * 4 <= max
}

interface DualProps {
  own: React.ReactNode
  /** combined fleet counterpart, `undefined` when no combined fleet is formed */
  combined?: React.ReactNode
}

// `combined (own)` inside tooltips, where there is room for both
const DualValue = ({ own, combined }: DualProps) =>
  combined == null ? (
    <>{own}</>
  ) : (
    <>
      {combined} ({own})
    </>
  )

// the combined fleet value, with this fleet's own value on hover
const DualStat = ({ own, combined }: DualProps) => {
  const { t } = useTranslation('main')
  if (combined == null) {
    return <>{own}</>
  }
  return (
    <Tooltip
      position={Position.BOTTOM}
      content={
        <span>
          {t('main:Fleet')}: {own}
        </span>
      }
    >
      <span>{combined}</span>
    </Tooltip>
  )
}

interface CountdownLabelProps {
  fleetId: string
  completeTime: number
  shouldNotify: boolean
  fleetName: string
}

const basicNotifyConfig: CountdownNotifyOptions<string> = {
  type: 'morale',
  title: i18next.t('main:Morale'),
  message: (names: string | string[]) =>
    `${names} ${i18next.t('main:have recovered from fatigue')}`,
  icon: path.join(ROOT, 'assets', 'img', 'operation', 'sortie.png'),
}

const CountdownLabel = memo(
  ({ fleetId, completeTime, shouldNotify, fleetName }: CountdownLabelProps) => {
    const notifier = useRef(new CountdownNotifier())
    const propsRef = useRef({ shouldNotify, completeTime, fleetName })
    // eslint-disable-next-line react-hooks-js/refs
    propsRef.current = { shouldNotify, completeTime, fleetName }

    const tick = useCallback(() => {
      const { shouldNotify: sn, completeTime: ct, fleetName: fn } = propsRef.current
      if (sn && ct >= 0) {
        notifier.current.tryNotify({ ...basicNotifyConfig, args: fn, completeTime: ct })
      }
    }, [])

    return (
      <span className="expedition-timer">
        <CountdownTimer
          isActive={isActive}
          countdownId={`resting-fleet-${fleetId}`}
          completeTime={completeTime}
          tickCallback={tick}
        />
      </span>
    )
  },
  (prev, next) => prev.completeTime === next.completeTime,
)
CountdownLabel.displayName = 'CountdownLabel'

const tykuSelectorFactory = memoizeId((fleetId: number) =>
  createSelector(fleetShipsEquipDataWithEscapeSelectorFactory(fleetId), (equipsData = []) =>
    getTyku(equipsData),
  ),
)

const admiralLevelSelector = createSelector(basicSelector, (basic) => basic?.api_level ?? 1)

const sakuSelectorFactory = memoizeId((fleetId: number) =>
  createSelector(
    [
      fleetShipsDataWithEscapeSelectorFactory(fleetId),
      fleetShipsEquipDataWithEscapeSelectorFactory(fleetId),
      admiralLevelSelector,
      fleetSlotCountSelectorFactory(fleetId),
    ],
    (shipsData = [], equipsData = [], admiralLevel, slotCount) => ({
      saku33: getSaku33(shipsData, equipsData, admiralLevel, 1.0, slotCount),
      saku33x2: getSaku33(shipsData, equipsData, admiralLevel, 2.0, slotCount),
      saku33x3: getSaku33(shipsData, equipsData, admiralLevel, 3.0, slotCount),
      saku33x4: getSaku33(shipsData, equipsData, admiralLevel, 4.0, slotCount),
    }),
  ),
)

const speedSelectorFactory = memoizeId((fleetId: number) =>
  createSelector(fleetShipsDataWithEscapeSelectorFactory(fleetId), (shipsData = []) =>
    getFleetSpeed(shipsData),
  ),
)

// > 0 once the 1st and 2nd fleet are joined into a combined fleet
const combinedFlagSelector = (state: RootState) => state?.sortie?.combinedFlag ?? 0

const combinedShipsDataSelector = createSelector(
  [fleetShipsDataSelectorFactory(0), fleetShipsDataSelectorFactory(1)],
  (mainShips = [], escortShips = []) => [...mainShips, ...escortShips],
)

const combinedTykuSelector = createSelector(
  [
    fleetShipsEquipDataWithEscapeSelectorFactory(0),
    fleetShipsEquipDataWithEscapeSelectorFactory(1),
  ],
  (mainEquips = [], escortEquips = []) => getTyku([...mainEquips, ...escortEquips]),
)

const combinedSakuSelector = createSelector(
  [
    fleetShipsDataWithEscapeSelectorFactory(0),
    fleetShipsDataWithEscapeSelectorFactory(1),
    fleetShipsEquipDataWithEscapeSelectorFactory(0),
    fleetShipsEquipDataWithEscapeSelectorFactory(1),
    admiralLevelSelector,
    fleetSlotCountSelectorFactory(0),
    fleetSlotCountSelectorFactory(1),
  ],
  (
    mainShips = [],
    escortShips = [],
    mainEquips = [],
    escortEquips = [],
    admiralLevel,
    mainSlotCount,
    escortSlotCount,
  ) => {
    return {
      saku33: getCombinedSaku33(
        mainShips,
        mainEquips,
        escortShips,
        escortEquips,
        admiralLevel,
        1.0,
        mainSlotCount,
        escortSlotCount,
      ),
      saku33x2: getCombinedSaku33(
        mainShips,
        mainEquips,
        escortShips,
        escortEquips,
        admiralLevel,
        2.0,
        mainSlotCount,
        escortSlotCount,
      ),
      saku33x3: getCombinedSaku33(
        mainShips,
        mainEquips,
        escortShips,
        escortEquips,
        admiralLevel,
        3.0,
        mainSlotCount,
        escortSlotCount,
      ),
      saku33x4: getCombinedSaku33(
        mainShips,
        mainEquips,
        escortShips,
        escortEquips,
        admiralLevel,
        4.0,
        mainSlotCount,
        escortSlotCount,
      ),
    }
  },
)

const combinedSpeedSelector = createSelector(
  [fleetShipsDataWithEscapeSelectorFactory(0), fleetShipsDataWithEscapeSelectorFactory(1)],
  (mainShips = [], escortShips = []) => getFleetSpeed([...mainShips, ...escortShips]),
)

interface ShipTotals {
  totalLv: number
  totalFP: number
  totalASW: number
  totalLoS: number
  totalAA: number
}

const sumShipStats = (shipsData: (ShipData | undefined)[] = []): ShipTotals => {
  const totals: ShipTotals = { totalLv: 0, totalFP: 0, totalASW: 0, totalLoS: 0, totalAA: 0 }
  shipsData.forEach((shipData) => {
    const _ship = shipData?.[0]
    if (_ship) {
      totals.totalLv += _ship.api_lv ?? 0
      totals.totalFP += _ship.api_karyoku?.[0] ?? 0
      totals.totalASW += _ship.api_taisen?.[0] ?? 0
      totals.totalLoS += _ship.api_sakuteki?.[0] ?? 0
      totals.totalAA += _ship.api_taiku?.[0] ?? 0
    }
  })
  return totals
}

const combinedStatSelector = createSelector(
  [combinedShipsDataSelector, combinedTykuSelector, combinedSakuSelector, combinedSpeedSelector],
  (shipsData, tyku, saku, fleetSpeed) => ({
    ...sumShipStats(shipsData),
    heavilyDamaged: shipsData.filter(isHeavilyDamaged).length,
    tyku,
    saku,
    fleetSpeed,
  }),
)

const fleetStatSelectorFactory = memoizeId((fleetId: number) =>
  createSelector(
    [
      fleetInBattleSelectorFactory(fleetId),
      fleetInExpeditionSelectorFactory(fleetId),
      fleetShipsDataSelectorFactory(fleetId),
      fleetNameSelectorFactory(fleetId),
      condTickSelector,
      fleetExpeditionSelectorFactory(fleetId),
      tykuSelectorFactory(fleetId),
      sakuSelectorFactory(fleetId),
      speedSelectorFactory(fleetId),
      configSelector,
      miscSelector,
    ],
    (
      inBattle,
      inExpedition,
      shipsData,
      fleetName,
      condTick,
      expedition,
      tyku,
      saku,
      fleetSpeed,
      cfg,
      { canNotify },
    ) => ({
      inExpedition,
      inBattle,
      shipsData,
      fleetName,
      condTick,
      expeditionEndTime: expedition[2] as number | undefined,
      tyku,
      saku,
      fleetSpeed,
      condTarget: cfg?.poi?.notify?.morale?.value ?? 49,
      canNotify,
    }),
  ),
)

interface FleetStatProps {
  fleetId: number
  isMini?: boolean
  isMainView?: boolean
}

export const FleetStat = memo(({ fleetId, isMini, isMainView = false }: FleetStatProps) => {
  const { t } = useTranslation('main')
  const selector = useMemo(() => fleetStatSelectorFactory(fleetId), [fleetId])
  const {
    inExpedition,
    inBattle,
    shipsData = [],
    fleetName,
    condTick,
    expeditionEndTime,
    tyku,
    saku,
    fleetSpeed,
    condTarget,
    canNotify,
  } = useSelector((state: RootState) => selector(state))

  const { saku33, saku33x2, saku33x3, saku33x4 } = saku
  const { speed } = fleetSpeed

  const combinedFlag = useSelector(combinedFlagSelector)
  // the combined fleet is made of the 1st (main) and 2nd (escort) fleet only
  const showCombined = combinedFlag > 0 && fleetId < 2
  const combined = useSelector((state: RootState) =>
    showCombined ? combinedStatSelector(state) : undefined,
  )

  const { totalLv, totalFP, totalASW, totalLoS, totalAA } = sumShipStats(shipsData)

  let completeTime: number
  if (inExpedition) {
    completeTime = expeditionEndTime ?? -1
  } else {
    const conds = shipsData.map((shipData) => shipData?.[0]?.api_cond ?? 0)
    completeTime = Math.max(...conds.map((cond) => recoveryEndTime(condTick, cond, condTarget)))
  }

  const timerId = useId()
  const heavilyDamaged = shipsData.filter(isHeavilyDamaged).length
  const { ref, minHeight } = useSharedHeight<HTMLDivElement>()

  return (
    <FleetStats className="fleet-stat" style={minHeight ? { minHeight } : undefined}>
      {isMini ? (
        <MiniStatLine ref={ref}>
          {combined && (
            <CombinedTag className="combined-fleet-mark" title={t('main:Combined Fleet (Fleet)')}>
              {t('main:ComFl')}
            </CombinedTag>
          )}
          <StatValue className="fleet-stat-value">
            <DualStat
              own={t(`main:${getSpeedLabel(speed)}`)}
              combined={combined && t(`main:${getSpeedLabel(combined.fleetSpeed.speed)}`)}
            />
          </StatValue>
          <Item label={t('main:FighterPowerShort')}>
            <DualStat own={tykuText(tyku)} combined={combined && tykuText(combined.tyku)} />
          </Item>
          <Item label={t('main:LOS')}>
            <DualStat
              own={saku33.total.toFixed(1)}
              combined={combined && combined.saku.saku33.total.toFixed(1)}
            />
          </Item>
          <Item label={t('data:Lv')}>
            <DualStat own={totalLv} combined={combined?.totalLv} />
          </Item>
          {(combined?.heavilyDamaged ?? heavilyDamaged) > 0 && (
            <MiniDamageAlert className="fleet-damage-alert">
              <DualStat
                own={t('main:HeavilyDamagedShort', { count: heavilyDamaged })}
                combined={
                  combined && t('main:HeavilyDamagedShort', { count: combined.heavilyDamaged })
                }
              />
            </MiniDamageAlert>
          )}
        </MiniStatLine>
      ) : (
        <StatLines ref={ref}>
          <StatLine>
            {combined && (
              <CombinedTag className="combined-fleet-mark" title={t('main:Combined Fleet (Fleet)')}>
                {t('main:ComFl')}
              </CombinedTag>
            )}
            <Item label={t('data:Speed')}>
              <DualStat
                own={t(`main:${getSpeedLabel(speed)}`)}
                combined={combined && t(`main:${getSpeedLabel(combined.fleetSpeed.speed)}`)}
              />
            </Item>
            <Item label={t('data:Lv')}>
              <DualStat own={totalLv} combined={combined?.totalLv} />
            </Item>
            <Item label={t('data:FP')}>
              <DualStat own={totalFP} combined={combined?.totalFP} />
            </Item>
            <Item label={t('data:ASW')}>
              <DualStat own={totalASW} combined={combined?.totalASW} />
            </Item>
            <Item label={t('data:AA')}>
              <DualStat own={totalAA} combined={combined?.totalAA} />
            </Item>
            <Item label={t('main:Fighter Power')}>
              <Tooltip
                position={Position.BOTTOM}
                content={
                  <div>
                    {combined && <div>{t('main:Combined Fleet (Fleet)')}</div>}
                    <div>
                      {t('main:Minimum FP')}:{' '}
                      <DualValue own={tyku.min} combined={combined?.tyku.min} />
                    </div>
                    <div>
                      {t('main:Maximum FP')}:{' '}
                      <DualValue own={tyku.max} combined={combined?.tyku.max} />
                    </div>
                    <div>
                      {t('main:Basic FP')}:{' '}
                      <DualValue own={tyku.basic} combined={combined?.tyku.basic} />
                    </div>
                  </div>
                }
              >
                <span>{tykuRangeText(combined?.tyku ?? tyku)}</span>
              </Tooltip>
            </Item>
            <Item label={t('main:LOS')}>
              <Tooltip
                position={Position.BOTTOM}
                content={
                  <InfoTooltip className="info-tooltip">
                    {combined && (
                      <ReconTile className="recon-title">
                        {t('main:Combined Fleet (Fleet)')}
                      </ReconTile>
                    )}
                    <ReconTile className="recon-title">{t('main:Total')}</ReconTile>
                    <InfoTooltipEntry className="info-tooltip-entry">
                      <InfoTooltipItem className="info-tooltip-item" />
                      <span>
                        <DualValue own={totalLoS} combined={combined?.totalLoS} />
                      </span>
                    </InfoTooltipEntry>
                    <ReconTile className="recon-title">{t('main:Formula 33')}</ReconTile>
                    <InfoTooltipEntry className="info-tooltip-entry">
                      <InfoTooltipItem className="info-tooltip-item">× 1</InfoTooltipItem>
                      <span>
                        <DualValue own={saku33.total} combined={combined?.saku.saku33.total} />
                      </span>
                    </InfoTooltipEntry>
                    <InfoTooltipEntry className="info-tooltip-entry">
                      <InfoTooltipItem className="info-tooltip-item">{'× 2'}</InfoTooltipItem>
                      <span>
                        <DualValue own={saku33x2.total} combined={combined?.saku.saku33x2.total} />
                      </span>
                    </InfoTooltipEntry>
                    <InfoTooltipEntry className="info-tooltip-entry">
                      <InfoTooltipItem className="info-tooltip-item">{'× 3'}</InfoTooltipItem>
                      <span>
                        <DualValue own={saku33x3.total} combined={combined?.saku.saku33x3.total} />
                      </span>
                    </InfoTooltipEntry>
                    <InfoTooltipEntry className="info-tooltip-entry">
                      <InfoTooltipItem className="info-tooltip-item">{'× 4'}</InfoTooltipItem>
                      <span>
                        <DualValue own={saku33x4.total} combined={combined?.saku.saku33x4.total} />
                      </span>
                    </InfoTooltipEntry>
                  </InfoTooltip>
                }
              >
                <span>{(combined?.saku.saku33 ?? saku33).total.toFixed(1)}</span>
              </Tooltip>
            </Item>
          </StatLine>
          <StatLine>
            <span>
              <Item label={inExpedition ? t('main:Expedition') : t('main:Resting')}>
                <CountdownLabel
                  fleetId={`${timerId}-${fleetId}`}
                  fleetName={fleetName}
                  completeTime={completeTime}
                  shouldNotify={!inExpedition && !inBattle && !isMainView && !!canNotify}
                />
              </Item>
              {!inExpedition && completeTime > 0 && (
                <> {t('main:UntilAllCond', { cond: condTarget })}</>
              )}
            </span>
            {(combined?.heavilyDamaged ?? heavilyDamaged) > 0 && (
              <DamageAlert className="fleet-damage-alert">
                <Icon icon="warning-sign" size={12} />
                <DualStat
                  own={t('main:HeavilyDamagedCount', { count: heavilyDamaged })}
                  combined={
                    combined && t('main:HeavilyDamagedCount', { count: combined.heavilyDamaged })
                  }
                />
              </DamageAlert>
            )}
          </StatLine>
        </StatLines>
      )}
    </FleetStats>
  )
})
FleetStat.displayName = 'FleetStat'
