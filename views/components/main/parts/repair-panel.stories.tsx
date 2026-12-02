import type { Meta, StoryObj } from '@storybook/react-vite'

import React from 'react'
import { expect, userEvent, waitFor, within } from 'storybook/test'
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

// Every dock occupied, each with a long in-game ship name and a different
// countdown colour band.
const allBusyDocks = [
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
    api_complete_time: NOW + 300_000,
    api_complete_time_str: '0:05:00',
    api_id: 2,
    api_item1: 30,
    api_item2: 20,
    api_ship_id: 5,
    api_state: RepairDockState.Repairing,
  }),
  createMockRepairDock({
    api_complete_time: NOW + 300_000,
    api_complete_time_str: '0:05:00',
    api_id: 3,
    api_item1: 200,
    api_item2: 100,
    api_ship_id: 2,
    api_state: RepairDockState.Repairing,
  }),
  createMockRepairDock({
    api_complete_time: NOW + 30_000,
    api_complete_time_str: '0:00:30',
    api_id: 4,
    api_item1: 20,
    api_item2: 10,
    api_ship_id: 4,
    api_state: RepairDockState.Repairing,
  }),
]

const mixedPortState = createPresetPortState({ info: { repairs: mixedDocks } })

const busyPortState = createPresetPortState({ info: { repairs: allBusyDocks } })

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

    // Hovering a running dock reveals the real completion time through the
    // production Tooltip.
    const firstCountdown = countdownTags[0]
    expect(firstCountdown).toBeInstanceOf(HTMLElement)
    if (!(firstCountdown instanceof HTMLElement)) return
    await userEvent.hover(firstCountdown)
    await waitFor(() => {
      expect(
        within(document.body).getByText(i18next.t('main:Finish By'), { exact: false }),
      ).toBeVisible()
    })
  },
  render: (args) => (
    <Frame>
      <RepairPanel {...args} />
    </Frame>
  ),
} satisfies Story

export const AllEmpty = {
  parameters: {
    portState: createPresetPortState({ info: { repairs: [] } }),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const emptyDocks = await canvas.findAllByText(i18next.t('main:Empty'))
    expect(emptyDocks).toHaveLength(4)
    expect(canvasElement.querySelectorAll('.empty-dock')).toHaveLength(4)
    expect(canvasElement.querySelectorAll('.countdown-timer-label')).toHaveLength(0)
  },
  render: (args) => (
    <Frame>
      <RepairPanel {...args} />
    </Frame>
  ),
} satisfies Story

export const AllBusy = {
  parameters: {
    a11y: {
      // Production Avatar renders ship portraits as an <img> without alt text
      // (axe image-alt). Tracked in poi#2753.
      test: 'todo',
    },
    portState: busyPortState,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    expect(canvasElement.querySelectorAll('.ndock-item')).toHaveLength(4)

    const names = [
      i18next.t('resources:赤城改二'),
      i18next.t('resources:吹雪改二'),
      i18next.t('resources:大和改二'),
      i18next.t('resources:夕張改二特'),
    ]
    for (const name of names) {
      expect(await canvas.findByText(name)).toBeVisible()
    }

    const countdownTags = canvasElement.querySelectorAll('.countdown-timer-label')
    expect(countdownTags).toHaveLength(4)
    // > 10 min, 5 min, 5 min, 30 s: primary, warning, warning, success.
    expect(countdownTags[0]).toHaveClass('bp6-intent-primary')
    expect(countdownTags[1]).toHaveClass('bp6-intent-warning')
    expect(countdownTags[2]).toHaveClass('bp6-intent-warning')
    expect(countdownTags[3]).toHaveClass('bp6-intent-success')
  },
  render: (args) => (
    <Frame>
      <RepairPanel {...args} />
    </Frame>
  ),
} satisfies Story

export const EditableMode = {
  args: {
    editable: true,
  },
  parameters: {
    a11y: {
      // Production Avatar renders ship portraits as an <img> without alt text
      // (axe image-alt). Tracked in poi#2753.
      test: 'todo',
    },
  },
  play: async ({ canvasElement }) => {
    const card = canvasElement.querySelector('.bp6-card')
    expect(card).toBeInstanceOf(HTMLElement)
    expect(card).toHaveClass('bp6-interactive')
    expect(card).toHaveClass('bp6-elevation-2')
    expect(canvasElement.querySelectorAll('.ndock-item')).toHaveLength(4)
    expect(await within(canvasElement).findByText(i18next.t('resources:赤城改二'))).toBeVisible()
  },
  render: (args) => (
    <Frame>
      <RepairPanel {...args} />
    </Frame>
  ),
} satisfies Story
