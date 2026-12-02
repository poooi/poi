import type { Meta, StoryObj } from '@storybook/react-vite'

import React from 'react'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import { styled } from 'styled-components'
import { getStore } from 'views/create-store'
import i18next from 'views/env-parts/i18next'
import { timeToString } from 'views/utils/tools'

import { createMockFleet } from '../../../../.storybook/fixtures/builders'
import { createPresetPortState } from '../../../../.storybook/fixtures/presets'
import { ExpeditionPanel } from './expedition-panel'

const NOW = Date.now()

const Frame = styled.div`
  height: 150px;
  width: 600px;
`

// Fleets 2-4 cover the three states the panel renders: an expedition that is
// still running, one that is about to return, and an idle fleet with no
// expedition assigned.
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
  createMockFleet({
    api_id: 4,
    api_name: '第四艦隊',
    api_ship: [1, -1, -1, -1, -1, -1],
  }),
]

// No expedition is running, so the panel renders the fleet readiness states
// instead: fully supplied, resupply needed, and currently in sortie.
const idleFleets = [
  createMockFleet({ api_id: 1, api_name: '第一艦隊', api_ship: [1, -1, -1, -1, -1, -1] }),
  createMockFleet({ api_id: 2, api_name: '第二艦隊', api_ship: [2, -1, -1, -1, -1, -1] }),
  createMockFleet({ api_id: 3, api_name: '第三艦隊', api_ship: [1, -1, -1, -1, -1, -1] }),
  createMockFleet({ api_id: 4, api_name: '第四艦隊' }),
]

const mixedPortState = createPresetPortState({ info: { fleets: mixedFleets } })

const idlePortState = createPresetPortState({
  info: { fleets: idleFleets },
  sortie: { sortieStatus: [false, false, false, true] },
})

/**
 * Build the warning fixture when the story opens. A module-level deadline is
 * already five minutes old in a long-lived Storybook session, which would turn
 * the five-minute warning row into a completed success row (poi#2774).
 */
const createReturningSoonPortState = () => {
  const now = Date.now()
  return createPresetPortState({
    info: {
      fleets: [
        createMockFleet({ api_id: 1, api_name: '第一艦隊' }),
        createMockFleet({
          api_id: 2,
          api_mission: [1, 5, now + 45_000, 0],
          api_name: '第二艦隊',
        }),
        createMockFleet({
          api_id: 3,
          api_mission: [1, 2, now + 300_000, 0],
          api_name: '第三艦隊',
        }),
        createMockFleet({ api_id: 4, api_name: '第四艦隊' }),
      ],
    },
  })
}

const meta = {
  args: {
    editable: false,
  },
  component: ExpeditionPanel,
  parameters: {
    layout: 'centered',
    portState: mixedPortState,
  },
  title: 'Main/ExpeditionPanel',
} satisfies Meta<typeof ExpeditionPanel>

export default meta

type Story = StoryObj<typeof meta>

const getCountdownTags = (canvasElement: HTMLElement) =>
  Array.from(canvasElement.querySelectorAll<HTMLElement>('.countdown-timer-label'))

const getRemainingSeconds = (tag: HTMLElement): number => {
  const match = /^(\d{2}):(\d{2}):(\d{2})$/.exec(tag.textContent?.trim() ?? '')
  expect(match).not.toBeNull()
  if (!match) throw new Error('countdown is not formatted as HH:mm:ss')
  return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3])
}

export const MixedFleets = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    // The first fleet cannot be sent on an expedition, so only fleets 2-4
    // produce a row.
    expect(canvasElement.querySelectorAll('.expedition-item')).toHaveLength(3)

    expect(await canvas.findByText(`05 - ${i18next.t('resources:海上護衛任務')}`)).toBeVisible()
    expect(await canvas.findByText(`02 - ${i18next.t('resources:長距離練習航海')}`)).toBeVisible()
    expect(await canvas.findByText(i18next.t('main:Ready'))).toBeVisible()

    const countdownTags = getCountdownTags(canvasElement)
    expect(countdownTags).toHaveLength(2)
    // Returning in under a minute is highlighted as nearly complete, while the
    // multi-hour expedition stays on the primary intent.
    expect(countdownTags[0]).toHaveClass('bp6-intent-success')
    expect(countdownTags[1]).toHaveClass('bp6-intent-primary')

    // The production Tooltip shows the real return time for the running
    // expedition, using the same absolute timestamp as the fixture.
    await userEvent.hover(countdownTags[0])
    await waitFor(() => {
      const tooltip = within(document.body)
      expect(tooltip.getByText(i18next.t('main:Return By'), { exact: false })).toBeVisible()
      expect(tooltip.getByText(timeToString(NOW + 45_000))).toBeVisible()
    })
  },
  render: (args) => (
    <Frame>
      <ExpeditionPanel {...args} />
    </Frame>
  ),
} satisfies Story

export const AllIdle = {
  parameters: {
    portState: idlePortState,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    expect(canvasElement.querySelectorAll('.expedition-item')).toHaveLength(3)
    expect(await canvas.findByText(i18next.t('main:Ready'))).toBeVisible()
    expect(await canvas.findByText(i18next.t('main:Resupply Needed'))).toBeVisible()
    expect(await canvas.findByText(i18next.t('main:In Sortie'))).toBeVisible()
    expect(getCountdownTags(canvasElement)).toHaveLength(0)
  },
  render: (args) => (
    <Frame>
      <ExpeditionPanel {...args} />
    </Frame>
  ),
} satisfies Story

export const ReturningSoonWarning = {
  parameters: {
    // Storybook keeps this story mounted across navigation, so resolving the
    // factory on each mount is what keeps the warning countdown fresh when the
    // story is reopened (poi#2774).
    portState: createReturningSoonPortState,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    expect(await canvas.findByText(`05 - ${i18next.t('resources:海上護衛任務')}`)).toBeVisible()
    expect(await canvas.findByText(`02 - ${i18next.t('resources:長距離練習航海')}`)).toBeVisible()

    // Deadlines come from the store the story just mounted, not module load.
    const now = Date.now()
    const missions = getStore('info.fleets').map((fleet) => fleet.api_mission?.[2] ?? -1)
    expect(missions[1] - now).toBeGreaterThan(30_000)
    expect(missions[1] - now).toBeLessThanOrEqual(45_000)
    expect(missions[2] - now).toBeGreaterThan(240_000)
    expect(missions[2] - now).toBeLessThanOrEqual(300_000)

    const countdownTags = getCountdownTags(canvasElement)
    expect(countdownTags).toHaveLength(2)

    // Source discrepancy: the matrix names "<1m" as the warning state, but the
    // production expedition thresholds are >10m primary, >60s warning, and
    // >=0 success. A return in 45s is therefore success, and the 5-minute row
    // is the real warning band. The story asserts the production behaviour and
    // the actual remaining time, not just a stale deadline.
    const nearReturn = getRemainingSeconds(countdownTags[0])
    expect(nearReturn).toBeGreaterThan(0)
    expect(nearReturn).toBeLessThanOrEqual(45)
    expect(countdownTags[0]).toHaveClass('bp6-intent-success')

    const warningReturn = getRemainingSeconds(countdownTags[1])
    expect(warningReturn).toBeGreaterThan(240)
    expect(warningReturn).toBeLessThanOrEqual(300)
    expect(countdownTags[1]).toHaveClass('bp6-intent-warning')
  },
  render: (args) => (
    <Frame>
      <ExpeditionPanel {...args} />
    </Frame>
  ),
} satisfies Story

export const EditableMode = {
  args: {
    editable: true,
  },
  play: async ({ canvasElement }) => {
    const card = canvasElement.querySelector('.bp6-card')
    expect(card).toBeInstanceOf(HTMLElement)
    expect(card).toHaveClass('bp6-interactive')
    expect(card).toHaveClass('bp6-elevation-2')
    expect(canvasElement.querySelectorAll('.expedition-item')).toHaveLength(3)
    expect(within(canvasElement).getByText(i18next.t('main:Ready'))).toBeVisible()
    expect(getCountdownTags(canvasElement)).toHaveLength(2)
  },
  render: (args) => (
    <Frame>
      <ExpeditionPanel {...args} />
    </Frame>
  ),
} satisfies Story
