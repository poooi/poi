import type { Meta, StoryObj } from '@storybook/react-vite'

import React from 'react'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import { styled } from 'styled-components'
import { getStore } from 'views/create-store'
import i18next from 'views/env-parts/i18next'
import { RepairDockState } from 'views/utils/game-utils'

import { createMockFleet, createMockRepairDock } from '../../../../../.storybook/fixtures/builders'
import { createPresetPortState } from '../../../../../.storybook/fixtures/presets'
import { MiniShip } from './index'

const NOW = Date.now()

type PortOverrides = Parameters<typeof createPresetPortState>[0]

const Frame = styled.div<{ width: number }>`
  height: 360px;
  width: ${({ width }) => width}px;
`

// Fleet I mixes every state the compact overview has to survive, and fleet II
// is a genuinely different, smaller fleet so switching is observable.
const miniShipOverrides: PortOverrides = {
  info: {
    fleets: [
      createMockFleet({
        api_id: 1,
        api_name: '第一艦隊',
        api_ship: [1, 2, 3, 4, 5, -1],
      }),
      createMockFleet({
        api_id: 2,
        api_name: '第二艦隊',
        api_ship: [6, -1, -1, -1, -1, -1],
      }),
      createMockFleet({ api_id: 3, api_name: '第三艦隊' }),
      createMockFleet({ api_id: 4, api_name: '第四艦隊' }),
    ],
    repairs: [
      createMockRepairDock({
        api_complete_time: NOW + 3_600_000,
        api_complete_time_str: '1:00:00',
        api_id: 1,
        api_item1: 80,
        api_item2: 40,
        api_ship_id: 3,
        api_state: RepairDockState.Repairing,
      }),
    ],
    ships: {
      // Event ship tags would add a third status label; keep the fleet states
      // focused on repair / resupply instead.
      1: { api_sally_area: 0 },
      // Heavy damage + fatigue, but fully supplied so the labels stay distinct.
      2: { api_bull: 350, api_cond: 15, api_fuel: 290, api_nowhp: 12, api_sally_area: 0 },
      // Resupply needed.
      4: { api_bull: 20, api_fuel: 10 },
      // Medium damage in fleet I.
      5: { api_nowhp: 12, api_sally_area: 0 },
    },
  },
}

const mixedPortState = createPresetPortState(miniShipOverrides)

const meta = {
  args: {
    editable: false,
  },
  component: MiniShip,
  parameters: {
    layout: 'centered',
    portState: mixedPortState,
  },
  title: 'Main/MiniShip/MiniShipPane',
} satisfies Meta<typeof MiniShip>

export default meta

type Story = StoryObj<typeof meta>

const hoverStatusLabel = async (tag: Element | undefined, expected: string) => {
  expect(tag).toBeInstanceOf(HTMLElement)
  if (!(tag instanceof HTMLElement)) return
  await userEvent.hover(tag)
  await waitFor(() => {
    expect(within(document.body).getByText(expected)).toBeVisible()
  })
}

const getDeck = (canvasElement: HTMLElement, index: number): HTMLElement => {
  const deck = canvasElement.querySelectorAll('.ship-deck')[index]
  expect(deck).toBeInstanceOf(HTMLElement)
  if (!(deck instanceof HTMLElement)) throw new Error(`ship deck ${index} not rendered`)
  return deck
}

export const MixedFleet = {
  parameters: {
    a11y: {
      // Production mini rows give their HP ProgressBar no accessible name
      // (aria-progressbar-name), render the landbase / context-menu icon buttons
      // without a name (button-name), and dim repairing HP text to 3.44:1
      // (color-contrast). Tracked in poi#2753.
      test: 'todo',
    },
  },
  play: async ({ canvasElement }) => {
    const firstDeck = getDeck(canvasElement, 0)

    // Full HP, heavy damage (red), repairing, resupply needed, medium damage
    // (orange), and the fatigued condition all live in fleet I.
    expect(within(firstDeck).getByText(i18next.t('resources:秋月改'))).toBeVisible()
    expect(within(firstDeck).getByText('37 / 37')).toBeVisible()
    expect(within(firstDeck).getByText('12 / 98')).toBeVisible()
    expect(within(firstDeck).getByText('60 / 81')).toBeVisible()
    expect(within(firstDeck).getByText('12 / 31')).toBeVisible()
    expect(within(firstDeck).getByText(i18next.t('resources:夕張改二特'))).toBeVisible()

    expect(firstDeck.querySelector('.ship-cond.poi-ship-cond-0')).toBeInstanceOf(HTMLElement)
    expect(firstDeck.querySelector('.hp-progress .bp6-intent-red')).toBeInstanceOf(HTMLElement)
    expect(firstDeck.querySelector('.hp-progress .bp6-intent-orange')).toBeInstanceOf(HTMLElement)

    const statusTags = firstDeck.querySelectorAll('.status-label .bp6-tag')
    expect(statusTags).toHaveLength(2)
    await hoverStatusLabel(statusTags[0], i18next.t('main:Repairing'))
    await hoverStatusLabel(statusTags[1], i18next.t('main:Resupply Needed'))

    const secondDeck = getDeck(canvasElement, 1)
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'II' }))
    await waitFor(() => expect(getStore('ui.activeFleetId')).toBe(1))
    await waitFor(() => {
      expect(getComputedStyle(secondDeck).contentVisibility).toBe('visible')
      expect(getComputedStyle(firstDeck).contentVisibility).toBe('hidden')
    })
    expect(within(secondDeck).getByText(i18next.t('resources:伊19改'))).toBeVisible()
    expect(within(firstDeck).queryByText(i18next.t('resources:伊19改'))).toBeNull()
  },
  render: (args) => (
    <Frame width={300}>
      <MiniShip {...args} />
    </Frame>
  ),
} satisfies Story

export const CompactColumns = {
  parameters: {
    a11y: {
      // Same production issues as MixedFleet: unnamed HP progress bars, icon-only
      // buttons, and dimmed repairing HP text below AA contrast. Tracked in poi#2753.
      test: 'todo',
    },
    portState: createPresetPortState({
      ...miniShipOverrides,
      // Just under the 240px compact breakpoint; 240px of canvas keeps the
      // compact grid from clipping at its minimum column widths.
      layout: { minishippane: { height: 360, width: 239 } },
    }),
  },
  play: async ({ canvasElement }) => {
    const firstDeck = getDeck(canvasElement, 0)
    expect(firstDeck.querySelectorAll('.ship-lv-avatar').length).toBeGreaterThan(0)
    expect(canvasElement.querySelectorAll('.ship-name')).toHaveLength(0)
    expect(within(firstDeck).getByText('12 / 98')).toBeVisible()
  },
  render: (args) => (
    <Frame width={240}>
      <MiniShip {...args} />
    </Frame>
  ),
} satisfies Story
