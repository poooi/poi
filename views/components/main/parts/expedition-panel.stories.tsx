import type { Meta, StoryObj } from '@storybook/react-vite'

import React from 'react'
import { expect, within } from 'storybook/test'
import { styled } from 'styled-components'
import i18next from 'views/env-parts/i18next'

import { createMockFleet } from '../../../../.storybook/fixtures/builders'
import { createPresetPortState } from '../../../../.storybook/fixtures/presets'
import { ExpeditionPanel } from './expedition-panel'

const NOW = Date.now()

const Frame = styled.div`
  height: 150px;
  width: 600px;
`

const mixedFleets = [
  createMockFleet({ api_id: 1, api_name: '第一艦隊', api_ship: [1, 2, 3, 4, -1, -1] }),
  createMockFleet({
    api_id: 2,
    api_mission: [1, 5, NOW + 45_000, 0],
    api_name: '第二艦隊',
    api_ship: [5, 6, -1, -1, -1, -1],
  }),
  createMockFleet({
    api_id: 3,
    api_mission: [1, 2, NOW + 7_200_000, 0],
    api_name: '第三艦隊',
    api_ship: [1, -1, -1, -1, -1, -1],
  }),
  createMockFleet({ api_id: 4, api_name: '第四艦隊' }),
]

const meta = {
  args: {
    editable: false,
  },
  component: ExpeditionPanel,
  parameters: {
    layout: 'centered',
    portState: createPresetPortState({ info: { fleets: mixedFleets } }),
  },
  title: 'Main/ExpeditionPanel',
} satisfies Meta<typeof ExpeditionPanel>

export default meta

type Story = StoryObj<typeof meta>

export const MixedExpeditions = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    // The first fleet cannot be sent on an expedition, so only fleets 2-4
    // produce a row.
    expect(canvasElement.querySelectorAll('.expedition-item')).toHaveLength(3)

    expect(await canvas.findByText(`05 - ${i18next.t('resources:海上護衛任務')}`)).toBeVisible()
    expect(await canvas.findByText(`02 - ${i18next.t('resources:長距離練習航海')}`)).toBeVisible()
    expect(await canvas.findByText(i18next.t('main:Ready'))).toBeVisible()

    const countdownTags = canvasElement.querySelectorAll('.countdown-timer-label')
    expect(countdownTags).toHaveLength(2)
    // Returning in under a minute is highlighted as nearly complete, while the
    // multi-hour expedition stays on the primary intent.
    expect(countdownTags[0]).toHaveClass('bp6-intent-success')
    expect(countdownTags[1]).toHaveClass('bp6-intent-primary')
  },
  render: (args) => (
    <Frame>
      <ExpeditionPanel {...args} />
    </Frame>
  ),
} satisfies Story

export const FleetReadiness = {
  parameters: {
    portState: createPresetPortState({
      info: {
        fleets: [
          createMockFleet({
            api_id: 1,
            api_name: '第一艦隊',
            api_ship: [1, 3, 4, -1, -1, -1],
          }),
          createMockFleet({
            api_id: 2,
            api_name: '第二艦隊',
            api_ship: [5, -1, -1, -1, -1, -1],
          }),
          createMockFleet({
            api_id: 3,
            api_name: '第三艦隊',
            api_ship: [2, -1, -1, -1, -1, -1],
          }),
          createMockFleet({ api_id: 4, api_name: '第四艦隊' }),
        ],
      },
      sortie: {
        sortieStatus: [false, false, false, true],
      },
    }),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    expect(await canvas.findByText(i18next.t('main:Ready'))).toBeVisible()
    expect(await canvas.findByText(i18next.t('main:Resupply Needed'))).toBeVisible()
    expect(await canvas.findByText(i18next.t('main:In Sortie'))).toBeVisible()
    expect(canvasElement.querySelectorAll('.countdown-timer-label')).toHaveLength(0)
  },
  render: (args) => (
    <Frame>
      <ExpeditionPanel {...args} />
    </Frame>
  ),
} satisfies Story
