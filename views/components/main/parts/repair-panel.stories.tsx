import type { Meta, StoryObj } from '@storybook/react-vite'

import React from 'react'
import { expect, within } from 'storybook/test'
import { styled } from 'styled-components'
import i18next from 'views/env-parts/i18next'
import { RepairDockState } from 'views/utils/game-utils'

import { createMockRepairDock } from '../../../../.storybook/fixtures/builders'
import { createPresetPortState } from '../../../../.storybook/fixtures/presets'
import { RepairPanel } from './repair-panel'

const NOW = Date.now()

const Frame = styled.div`
  height: 180px;
  width: 760px;
`

// One dock of each state the panel is expected to handle: a long repair, a
// nearly finished repair, an empty dock, and a dock that is still locked.
const mixedDocks = [
  createMockRepairDock({
    api_complete_time: NOW + 5_400_000,
    api_complete_time_str: '1:30:00',
    api_id: 1,
    api_item1: 120,
    api_item2: 60,
    api_ship_id: 3,
    api_state: RepairDockState.Repairing,
  }),
  createMockRepairDock({
    api_complete_time: NOW + 30_000,
    api_complete_time_str: '0:00:30',
    api_id: 2,
    api_item1: 20,
    api_item2: 10,
    api_ship_id: 5,
    api_state: RepairDockState.Repairing,
  }),
  createMockRepairDock({ api_id: 3 }),
  createMockRepairDock({ api_id: 4, api_state: RepairDockState.Locked }),
]

const mixedPortState = createPresetPortState({ info: { repairs: mixedDocks } })

const meta = {
  args: {
    editable: false,
  },
  component: RepairPanel,
  parameters: {
    layout: 'centered',
    portState: mixedPortState,
  },
  title: 'Main/RepairPanel',
} satisfies Meta<typeof RepairPanel>

export default meta

type Story = StoryObj<typeof meta>

export const MixedDocks = {
  parameters: {
    a11y: {
      // Production Avatar renders ship portraits as an <img> without alt text
      // (axe image-alt). Tracked in poi#2753.
      test: 'todo',
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    expect(canvasElement.querySelectorAll('.ndock-item')).toHaveLength(4)

    expect(await canvas.findByText(i18next.t('resources:赤城改二'))).toBeVisible()
    expect(await canvas.findByText(i18next.t('resources:吹雪改二'))).toBeVisible()
    expect(await canvas.findByText(i18next.t('main:Empty'))).toBeVisible()
    expect(await canvas.findByText(i18next.t('main:Locked'))).toBeVisible()

    const countdownTags = canvasElement.querySelectorAll('.countdown-timer-label')
    expect(countdownTags).toHaveLength(2)
    expect(countdownTags[0]).toHaveClass('bp6-intent-primary')
    expect(countdownTags[1]).toHaveClass('bp6-intent-success')
  },
  render: (args) => (
    <Frame>
      <RepairPanel {...args} />
    </Frame>
  ),
} satisfies Story

export const NoActiveDocks = {
  parameters: {
    portState: createPresetPortState({ info: { repairs: [] } }),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const emptyDocks = await canvas.findAllByText(i18next.t('main:Empty'))
    expect(emptyDocks).toHaveLength(4)
    expect(canvasElement.querySelectorAll('.countdown-timer-label')).toHaveLength(0)
  },
  render: (args) => (
    <Frame>
      <RepairPanel {...args} />
    </Frame>
  ),
} satisfies Story
