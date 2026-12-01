import type { Meta, StoryObj } from '@storybook/react-vite'

import { Intent } from '@blueprintjs/core'
import React from 'react'
import { expect } from 'storybook/test'
import { styled } from 'styled-components'

import { CountdownNotifierLabel } from './countdown-timer'

const NOW = Date.now()

const Frame = styled.div`
  align-items: center;
  display: flex;
  height: 80px;
  justify-content: center;
  width: 220px;
`

// Mirrors the repair/expedition badge thresholds: hours of work is primary,
// under ten minutes is a warning, and a finished timer turns success.
const getLabelStyle = (_props: unknown, timeRemaining: number): Intent =>
  timeRemaining > 600
    ? Intent.PRIMARY
    : timeRemaining > 60
      ? Intent.WARNING
      : timeRemaining >= 0
        ? Intent.SUCCESS
        : Intent.NONE

const renderTimer = (completeTime: number) => (
  <Frame>
    <CountdownNotifierLabel
      timerKey="story-countdown"
      completeTime={completeTime}
      getLabelStyle={getLabelStyle}
    />
  </Frame>
)

const getCountdownTag = (canvasElement: HTMLElement): HTMLElement => {
  const tag = canvasElement.querySelector('.countdown-timer-label')
  expect(tag).toBeInstanceOf(HTMLElement)
  if (!(tag instanceof HTMLElement)) throw new Error('countdown tag not rendered')
  return tag
}

const meta = {
  args: {
    completeTime: NOW + 7_200_000,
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

export const Running = {
  play: async ({ canvasElement }) => {
    const tag = getCountdownTag(canvasElement)
    expect(tag).toHaveTextContent(/^\d{2}:\d{2}:\d{2}$/)
    expect(tag).toHaveClass('bp6-intent-primary')
  },
  render: () => renderTimer(NOW + 7_200_000),
} satisfies Story

export const EndingSoon = {
  play: async ({ canvasElement }) => {
    const tag = getCountdownTag(canvasElement)
    expect(tag).toHaveTextContent(/^\d{2}:\d{2}:\d{2}$/)
    expect(tag).toHaveClass('bp6-intent-warning')
  },
  render: () => renderTimer(NOW + 240_000),
} satisfies Story

export const Completed = {
  play: async ({ canvasElement }) => {
    const tag = getCountdownTag(canvasElement)
    expect(tag).toHaveTextContent('00:00:00')
    expect(tag).toHaveClass('bp6-intent-success')
  },
  render: () => renderTimer(NOW - 60_000),
} satisfies Story
