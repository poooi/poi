import type { Meta, StoryObj } from '@storybook/react-vite'

import { Intent } from '@blueprintjs/core'
import React from 'react'
import { expect } from 'storybook/test'
import { styled } from 'styled-components'
import { resolveTime } from 'views/utils/tools'

import { CountdownNotifierLabel } from './countdown-timer'

const Frame = styled.div`
  align-items: center;
  display: flex;
  height: 80px;
  justify-content: center;
  width: 260px;
`

// Mirrors the repair / expedition badge thresholds: hours of work is primary,
// under ten minutes is a warning, and a finished timer turns success.
const getLabelStyle = (_props: unknown, timeRemaining: number): Intent =>
  timeRemaining > 600
    ? Intent.PRIMARY
    : timeRemaining > 60
      ? Intent.WARNING
      : timeRemaining >= 0
        ? Intent.SUCCESS
        : Intent.NONE

interface CountdownFixtureProps {
  offsetMs: number
  prefix: string
  getLabelStyle?: React.ComponentProps<typeof CountdownNotifierLabel>['getLabelStyle']
  resolveTime?: React.ComponentProps<typeof CountdownNotifierLabel>['resolveTime']
}

/**
 * Anchor the deadline at mount instead of module evaluation, so a story opened
 * later still shows the state it demonstrates. `useId` gives every mounted
 * example its own ticker registration, even when the docs page renders all of
 * them at once (poi#2755).
 */
const CountdownFixture = ({
  offsetMs,
  prefix,
  getLabelStyle: labelStyle,
  resolveTime: formatter,
}: CountdownFixtureProps) => {
  const [mountedAt] = React.useState(() => Date.now())
  const timerKey = `${prefix}-${React.useId()}`

  return (
    <Frame>
      <CountdownNotifierLabel
        timerKey={timerKey}
        completeTime={mountedAt + offsetMs}
        getLabelStyle={labelStyle}
        resolveTime={formatter}
      />
    </Frame>
  )
}

const getCountdownTag = (canvasElement: HTMLElement): HTMLElement => {
  const tag = canvasElement.querySelector('.countdown-timer-label')
  expect(tag).toBeInstanceOf(HTMLElement)
  if (!(tag instanceof HTMLElement)) throw new Error('countdown tag not rendered')
  return tag
}

const getRemainingSeconds = (tag: HTMLElement): number => {
  const match = /^(\d{2}):(\d{2}):(\d{2})$/.exec(tag.textContent?.trim() ?? '')
  expect(match).not.toBeNull()
  if (!match) throw new Error('countdown is not formatted as HH:mm:ss')
  return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3])
}

const expectRunningFormatter = (tag: HTMLElement, expectedSeconds: number) => {
  const remaining = getRemainingSeconds(tag)
  // Allow for a tick or two between mount and the assertion, but reject a
  // formatter that drifts or renders a different duration.
  expect(remaining).toBeLessThanOrEqual(expectedSeconds)
  expect(remaining).toBeGreaterThan(expectedSeconds - 30)
  expect(tag).toHaveTextContent(resolveTime(remaining))
}

const meta = {
  args: {
    completeTime: 0,
    timerKey: 'story-countdown',
  },
  component: CountdownNotifierLabel,
  parameters: {
    layout: 'centered',
  },
  title: 'Main/CountdownTimer',
} satisfies Meta<typeof CountdownNotifierLabel>

export default meta

type Story = StoryObj<typeof meta>

export const NormalCountdown = {
  play: async ({ canvasElement }) => {
    const tag = getCountdownTag(canvasElement)
    expectRunningFormatter(tag, 7_200)
    expect(tag).toHaveClass('bp6-intent-primary')
  },
  render: () => (
    <CountdownFixture
      offsetMs={7_200_000}
      prefix="countdown-normal"
      getLabelStyle={getLabelStyle}
    />
  ),
} satisfies Story

export const WarningThreshold = {
  play: async ({ canvasElement }) => {
    const tag = getCountdownTag(canvasElement)
    // Exactly ten minutes is the production warning boundary (the primary
    // branch requires > 600 seconds).
    expectRunningFormatter(tag, 600)
    expect(tag).toHaveClass('bp6-intent-warning')
  },
  render: () => (
    <CountdownFixture offsetMs={600_000} prefix="countdown-warning" getLabelStyle={getLabelStyle} />
  ),
} satisfies Story

export const CompletedZero = {
  play: async ({ canvasElement }) => {
    const tag = getCountdownTag(canvasElement)
    expect(tag).toHaveTextContent('00:00:00')
    expect(tag).toHaveClass('bp6-intent-success')

    // Let the ticker fire once: the completed timer must stay clamped at zero
    // instead of rendering a negative remaining time.
    await new Promise((resolve) => setTimeout(resolve, 1_100))
    expect(tag).toHaveTextContent('00:00:00')
    expect(tag).toHaveClass('bp6-intent-success')
  },
  render: () => (
    <CountdownFixture offsetMs={0} prefix="countdown-completed" getLabelStyle={getLabelStyle} />
  ),
} satisfies Story

export const CustomFormatter = {
  play: async ({ canvasElement }) => {
    const tag = getCountdownTag(canvasElement)
    expect(tag).toHaveTextContent('5 min')
    expect(tag).toHaveClass('bp6-intent-warning')
  },
  render: () => (
    <CountdownFixture
      offsetMs={300_000}
      prefix="countdown-custom"
      getLabelStyle={getLabelStyle}
      resolveTime={(seconds) => `${Math.ceil(seconds / 60)} min`}
    />
  ),
} satisfies Story
