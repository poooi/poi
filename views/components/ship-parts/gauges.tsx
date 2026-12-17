import type { MaterialIntent } from 'views/utils/game-utils'

import { Classes, Colors } from '@blueprintjs/core'
import classNames from 'classnames'
import React from 'react'
import { css, styled } from 'styled-components'
import { getCondStyle, getHpStyle, getMaterialStyle } from 'views/utils/game-utils'

// Gauge colors follow the panel design, which uses Blueprint's palette: one scale for HP
// and supply alike. The thresholds stay poi's own (getHpStyle / getMaterialStyle).
const GAUGE_COLORS: Record<MaterialIntent, string> = {
  green: Colors.GREEN4,
  yellow: '#D1B03A',
  orange: Colors.ORANGE4,
  red: Colors.RED4,
}

const clampPercent = (value: number) =>
  Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 0

const track = css`
  position: relative;
  overflow: hidden;
  background-color: ${Colors.LIGHT_GRAY1};

  .${Classes.DARK} & {
    background-color: ${Colors.DARK_GRAY4};
  }
`

// Current HP leads, tinted once the ship is moderately or heavily damaged; the maximum is
// secondary. Both stay in one `.ship-hp` element so its text still reads "now / max".
const HpNow = styled.span<{ $compact?: boolean; $percent: number }>`
  font-weight: 600;
  font-size: ${({ $compact }) => ($compact ? 15 : 18)}px;
  font-variant-numeric: tabular-nums;
  ${({ $percent }) =>
    $percent <= 50 &&
    css`
      color: ${$percent > 25 ? Colors.ORANGE2 : Colors.RED2};

      .${Classes.DARK} & {
        color: ${$percent > 25 ? Colors.GOLD4 : Colors.RED5};
      }
    `}
`

const HpMax = styled.span<{ $compact?: boolean }>`
  /* muted against the HP number, but still readable on either theme's panel */
  color: ${Colors.GRAY1};

  .${Classes.DARK} & {
    color: ${Colors.GRAY4};
  }

  font-size: ${({ $compact }) => ($compact ? 11 : 12)}px;
  font-variant-numeric: tabular-nums;
`

export const HpText = ({ now, max, compact }: { now: number; max: number; compact?: boolean }) => (
  <>
    <HpNow className="hp-now" $compact={compact} $percent={max > 0 ? (now / max) * 100 : 100}>
      {now}
    </HpNow>
    <HpMax className="hp-max" $compact={compact}>
      {' '}
      / {max}
    </HpMax>
  </>
)

// The HP bar marks 25 / 50 / 75%, the heavy / moderate / minor damage thresholds, so how
// close a ship is to the next state reads at a glance.
const HpTrack = styled.div<{ $height: number }>`
  ${track}
  --hp-tick: ${Colors.WHITE};

  height: ${({ $height }) => $height}px;
  border-radius: ${({ $height }) => $height / 2}px;

  .${Classes.DARK} & {
    --hp-tick: ${Colors.DARK_GRAY1};
  }

  &::after {
    content: '';
    position: absolute;
    inset: 0;
    background: linear-gradient(
      to right,
      transparent calc(25% - 0.5px),
      var(--hp-tick) 0 calc(25% + 0.5px),
      transparent 0 calc(50% - 0.5px),
      var(--hp-tick) 0 calc(50% + 0.5px),
      transparent 0 calc(75% - 0.5px),
      var(--hp-tick) 0 calc(75% + 0.5px),
      transparent 0
    );
  }
`

const Meter = styled.div`
  height: 100%;
  border-radius: inherit;
`

export const HpBar = ({ percent, height = 6 }: { percent: number; height?: number }) => {
  const value = clampPercent(percent)
  const style = getHpStyle(value)
  return (
    <HpTrack
      className={classNames('hp-bar', `hp-bar-${style}`)}
      $height={height}
      role="meter"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(value)}
    >
      <Meter style={{ width: `${value}%`, backgroundColor: GAUGE_COLORS[style] }} />
    </HpTrack>
  )
}

// A thin gauge for fuel or ammo: vertical in the ship row, horizontal in the ship card.
const SupplyTrack = styled.div<{ $horizontal?: boolean }>`
  ${track}
  display: flex;
  align-items: flex-end;
  border-radius: 3px;
  ${({ $horizontal }) =>
    $horizontal
      ? css`
          width: 100%;
          height: 6px;
        `
      : css`
          width: 6px;
          height: 100%;
        `}
`

export const SupplyBar = ({ percent, horizontal }: { percent: number; horizontal?: boolean }) => {
  const value = clampPercent(percent)
  const style = getMaterialStyle(value)
  return (
    <SupplyTrack
      className={classNames('supply-bar', `supply-bar-${style}`)}
      $horizontal={horizontal}
    >
      <Meter
        style={{
          width: horizontal ? `${value}%` : '100%',
          height: horizontal ? '100%' : `${value}%`,
          backgroundColor: GAUGE_COLORS[style],
        }}
      />
    </SupplyTrack>
  )
}

// Progress through the current level, from api_exp[2]; drawn along the bottom of the
// avatar, so the track darkens whatever art is behind it.
const ExpTrack = styled.div`
  position: relative;
  height: 3px;
  overflow: hidden;
  background-color: rgb(0 0 0 / 0.35);
`

export const ExpBar = ({ percent, className }: { percent: number; className?: string }) => (
  <ExpTrack className={classNames('exp-bar', className)}>
    <Meter style={{ width: `${clampPercent(percent)}%`, backgroundColor: Colors.BLUE4 }} />
  </ExpTrack>
)

type CondBand = 'sparkle' | 'normal' | 'low' | 'tired' | 'exhausted'

const getCondBand = (cond: number): CondBand => {
  if (cond >= 50) return 'sparkle'
  if (cond >= 40) return 'normal'
  if (cond >= 30) return 'low'
  if (cond >= 20) return 'tired'
  return 'exhausted'
}

// [light background, light text, dark background, dark text]; dark is the design's
const COND_COLORS: Record<CondBand, [string, string, string, string]> = {
  sparkle: ['rgb(251 208 101 / 0.3)', Colors.GOLD2, 'rgb(251 208 101 / 0.18)', Colors.GOLD5],
  normal: [Colors.LIGHT_GRAY3, 'inherit', Colors.DARK_GRAY3, Colors.LIGHT_GRAY5],
  low: [Colors.LIGHT_GRAY3, Colors.GRAY1, Colors.DARK_GRAY3, Colors.GRAY4],
  tired: ['rgb(236 154 60 / 0.2)', Colors.ORANGE2, 'rgb(236 154 60 / 0.18)', Colors.GOLD4],
  exhausted: ['rgb(231 106 110 / 0.2)', Colors.RED2, 'rgb(231 106 110 / 0.18)', Colors.RED5],
}

// Morale as a tinted pill: gold when sparkled, orange / red when tired. Keeps the
// `poi-ship-cond-*` classes themes and plugins select on, minus their marker square.
const CondPillBase = styled.span<{ $band: CondBand; $compact?: boolean }>`
  && {
    display: inline-block;
    min-width: ${({ $compact }) => ($compact ? 30 : 36)}px;
    margin-right: 0;
    padding: ${({ $compact }) => ($compact ? 2 : 3)}px 0;
    border-radius: ${({ $compact }) => ($compact ? 5 : 6)}px;
    box-sizing: border-box;
    text-align: center;
    font-size: ${({ $compact }) => ($compact ? 12 : 14)}px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    line-height: 1.2;
    ${({ $band }) => {
      const [lightBg, light, darkBg, dark] = COND_COLORS[$band]
      return css`
        background-color: ${lightBg};
        color: ${light};

        .${Classes.DARK} & {
          background-color: ${darkBg};
          color: ${dark};
        }
      `
    }}
  }

  &&::after {
    display: none;
  }
`

export const CondPill = ({
  cond,
  compact,
  className,
}: {
  cond: number
  compact?: boolean
  className?: string
}) => (
  <CondPillBase
    $band={getCondBand(cond)}
    $compact={compact}
    className={classNames('ship-cond', getCondStyle(cond), className)}
  >
    {cond}
  </CondPillBase>
)
