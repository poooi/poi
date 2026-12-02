import type { Meta, StoryObj } from '@storybook/react-vite'

import React from 'react'
import { Provider } from 'react-redux'
import { expect, spyOn, userEvent, waitFor, within } from 'storybook/test'
import { styled } from 'styled-components'
import { getStore } from 'views/create-store'
import i18next from 'views/env-parts/i18next'
import { timeToString } from 'views/utils/tools'

import { createMockFleet } from '../../../../.storybook/fixtures/builders'
import { createPresetPortState } from '../../../../.storybook/fixtures/presets'
import { createStoryStore } from '../../../../.storybook/store-utils'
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

/**
 * The fixture owns its store, so mounting it with a new React key re-runs the
 * lazy initializer and re-anchors the deadlines just like reopening the story.
 */
const ReturningSoonFixture = () => {
  const [store] = React.useState(() => createStoryStore(createReturningSoonPortState()))

  return (
    <Provider store={store}>
      <Frame>
        <ExpeditionPanel editable={false} />
      </Frame>
    </Provider>
  )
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

const expectReturningSoonDeadlines = (anchor: number) => {
  const missions = getStore('info.fleets').map((fleet) => fleet.api_mission?.[2] ?? -1)
  expect(missions[1] - anchor).toBeGreaterThan(30_000)
  expect(missions[1] - anchor).toBeLessThan(46_000)
  expect(missions[2] - anchor).toBeGreaterThan(240_000)
  expect(missions[2] - anchor).toBeLessThan(301_000)
}

const expectReturningSoonWarning = (canvasElement: HTMLElement) => {
  const countdownTags = getCountdownTags(canvasElement)
  expect(countdownTags).toHaveLength(2)

  // Source discrepancy: the matrix names "<1m" as the warning state, but the
  // production expedition thresholds are >10m primary, >60s warning, and
  // >=0 success. A return in 45s is therefore success, and the 5-minute row
  // is the real warning band.
  const nearReturn = getRemainingSeconds(countdownTags[0])
  expect(nearReturn).toBeGreaterThan(0)
  expect(nearReturn).toBeLessThanOrEqual(45)
  expect(countdownTags[0]).toHaveClass('bp6-intent-success')

  const warningReturn = getRemainingSeconds(countdownTags[1])
  expect(warningReturn).toBeGreaterThan(240)
  expect(warningReturn).toBeLessThanOrEqual(300)
  expect(countdownTags[1]).toHaveClass('bp6-intent-warning')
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
  play: async ({ canvasElement, mount }) => {
    await mount()
    const canvas = within(canvasElement)
    expect(await canvas.findByText(`05 - ${i18next.t('resources:海上護衛任務')}`)).toBeVisible()
    expect(await canvas.findByText(`02 - ${i18next.t('resources:長距離練習航海')}`)).toBeVisible()

    // Deadlines come from the store the fixture mounted, not module load.
    const mountedAt = Date.now()
    expectReturningSoonDeadlines(mountedAt)
    expectReturningSoonWarning(canvasElement)

    // Reopen six minutes later. A new key remounts the fixture and its lazy
    // store initializer, which must build fresh deadlines from the fake clock.
    const reopenedAt = mountedAt + 6 * 60_000
    const clock = spyOn(Date, 'now').mockReturnValue(reopenedAt)
    try {
      await mount(<ReturningSoonFixture key="reopened" />)
      expectReturningSoonDeadlines(reopenedAt)
      expectReturningSoonWarning(canvasElement)
    } finally {
      clock.mockRestore()
    }

    // Restore the clock and leave the final mounted state interactive.
    const finalMountAt = Date.now()
    await mount(<ReturningSoonFixture key="final" />)
    expectReturningSoonDeadlines(finalMountAt)
    expectReturningSoonWarning(canvasElement)
  },
  render: () => <ReturningSoonFixture key="initial" />,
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
