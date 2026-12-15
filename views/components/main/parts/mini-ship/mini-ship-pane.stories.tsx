import type { Meta, StoryObj } from '@storybook/react-vite'

import React from 'react'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import { styled } from 'styled-components'
import { dispatch, getStore } from 'views/create-store'
import i18next from 'views/env-parts/i18next'
import { createConfigAction } from 'views/redux/actions'
import { RepairDockState } from 'views/utils/game-utils'

import { createMockFleet, createMockRepairDock } from '../../../../../.storybook/fixtures/builders'
import { createPresetPortState } from '../../../../../.storybook/fixtures/presets'
import { MiniShip } from './index'

// HP renders as separate "now" and " / max" spans inside `.ship-hp`
const hpText = (text: string) => (_content: string, element: Element | null) =>
  element?.classList.contains('ship-hp') === true && element.textContent === text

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

// Four one-ship fleets make each tab's roster and computed fleet stat distinct.
const multiFleetOverrides: PortOverrides = {
  info: {
    fleets: [
      createMockFleet({ api_id: 1, api_name: '第一艦隊', api_ship: [1, 2, -1, -1, -1, -1] }),
      createMockFleet({ api_id: 2, api_name: '第二艦隊', api_ship: [3, -1, -1, -1, -1, -1] }),
      createMockFleet({ api_id: 3, api_name: '第三艦隊', api_ship: [4, -1, -1, -1, -1, -1] }),
      createMockFleet({ api_id: 4, api_name: '第四艦隊', api_ship: [5, -1, -1, -1, -1, -1] }),
    ],
  },
}

const emptyFleetOverrides: PortOverrides = {
  info: {
    airbase: [],
    fleets: [
      createMockFleet({ api_id: 1, api_name: '第一艦隊' }),
      createMockFleet({ api_id: 2, api_name: '第二艦隊' }),
      createMockFleet({ api_id: 3, api_name: '第三艦隊' }),
      createMockFleet({ api_id: 4, api_name: '第四艦隊' }),
    ],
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

// a hidden deck keeps its stat bar laid out and hides the ship list with content-visibility
const deckVisibility = (deck: HTMLElement) =>
  deck.lastElementChild ? getComputedStyle(deck.lastElementChild).contentVisibility : undefined

const expectDeckVisible = async (canvasElement: HTMLElement, index: number) => {
  const deck = getDeck(canvasElement, index)
  await waitFor(() => {
    expect(deckVisibility(deck)).toBe('visible')
  })
  return deck
}

const expectImagesLoaded = async (root: HTMLElement, selector: string, count: number) => {
  const images = Array.from(root.querySelectorAll<HTMLImageElement>(selector))
  expect(images).toHaveLength(count)
  for (const image of images) {
    expect(image.src.startsWith('file:')).toBe(false)
    await waitFor(() => {
      expect(image.complete).toBe(true)
      expect(image.naturalWidth).toBeGreaterThan(0)
    })
  }
}

const getSwitchButtons = (canvasElement: HTMLElement): HTMLButtonElement[] => {
  const switchBar = canvasElement.querySelector('.miniship-switch')
  expect(switchBar).toBeInstanceOf(HTMLElement)
  if (!(switchBar instanceof HTMLElement)) return []
  const buttons = Array.from(switchBar.querySelectorAll('button'))
  // Four fleet tabs followed by the land-base tab.
  expect(buttons).toHaveLength(5)
  return buttons
}

export const FleetOneMixedStatus = {
  play: async ({ canvasElement }) => {
    const firstDeck = getDeck(canvasElement, 0)

    // Full HP, heavy damage (red), repairing, resupply needed, medium damage
    // (orange), and the fatigued condition all live in fleet I.
    expect(within(firstDeck).getByText(i18next.t('resources:秋月改'))).toBeVisible()
    expect(within(firstDeck).getByText(hpText('37 / 37'))).toBeVisible()
    expect(within(firstDeck).getByText(hpText('12 / 98'))).toBeVisible()
    expect(within(firstDeck).getByText(hpText('60 / 81'))).toBeVisible()
    expect(within(firstDeck).getByText(hpText('12 / 31'))).toBeVisible()
    expect(within(firstDeck).getByText(i18next.t('resources:夕張改二特'))).toBeVisible()

    expect(firstDeck.querySelector('.ship-cond.poi-ship-cond-0')).toBeInstanceOf(HTMLElement)
    expect(firstDeck.querySelector('.hp-progress .hp-bar-red')).toBeInstanceOf(HTMLElement)
    expect(firstDeck.querySelector('.hp-progress .hp-bar-orange')).toBeInstanceOf(HTMLElement)

    // The slowest ship sets the fleet speed, and the mini FleetStat recomputes it.
    expect(firstDeck.querySelector('.fleet-stat')?.textContent).toContain(i18next.t('main:Slow'))

    const statusTags = firstDeck.querySelectorAll('.status-label .bp6-tag')
    expect(statusTags).toHaveLength(2)
    await hoverStatusLabel(statusTags[0], i18next.t('main:Repairing'))
    await hoverStatusLabel(statusTags[1], i18next.t('main:Resupply Needed'))

    // Hovering a ship tile opens the compact slotitem summary.
    const shipTile = firstDeck.querySelector('.ship-tile')
    expect(shipTile).toBeInstanceOf(HTMLElement)
    if (shipTile instanceof HTMLElement) {
      await userEvent.hover(shipTile)
      await waitFor(
        () => {
          expect(document.body.querySelector('.ship-pop')).toBeInstanceOf(HTMLElement)
          expect(
            within(document.body).getByText(i18next.t('resources:13号対空電探改')),
          ).toBeVisible()
        },
        { timeout: 3000 },
      )
      await userEvent.unhover(shipTile)
    }

    const secondDeck = getDeck(canvasElement, 1)
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'II' }))
    await waitFor(() => expect(getStore('ui.activeFleetId')).toBe(1))
    await waitFor(() => {
      expect(deckVisibility(secondDeck)).toBe('visible')
      expect(deckVisibility(firstDeck)).toBe('hidden')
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

export const MultiFleetSwitch = {
  parameters: {
    portState: createPresetPortState(multiFleetOverrides),
  },
  play: async ({ canvasElement }) => {
    const fleetButtons = getSwitchButtons(canvasElement)
    const expectations = [
      { name: i18next.t('resources:秋月改'), speed: 'Fast' },
      { name: i18next.t('resources:赤城改二'), speed: 'Fast' },
      { name: i18next.t('resources:夕張改二特'), speed: 'Slow' },
      { name: i18next.t('resources:吹雪改二'), speed: 'Fast' },
    ]

    for (const [index, expected] of expectations.entries()) {
      const button = fleetButtons[index]
      expect(button).toBeInstanceOf(HTMLButtonElement)
      if (!(button instanceof HTMLButtonElement)) continue
      await userEvent.click(button)
      await waitFor(() => expect(getStore('ui.activeFleetId')).toBe(index))

      const deck = await expectDeckVisible(canvasElement, index)
      expect(within(deck).getByText(expected.name)).toBeVisible()
      expect(deck.querySelector('.fleet-stat')?.textContent).toContain(
        i18next.t(`main:${expected.speed}`),
      )
    }

    const landbaseButton = fleetButtons[4]
    expect(landbaseButton).toBeInstanceOf(HTMLButtonElement)
    if (!(landbaseButton instanceof HTMLButtonElement)) return
    await userEvent.click(landbaseButton)
    await waitFor(() => expect(getStore('ui.activeFleetId')).toBe(4))

    const landbaseDeck = await expectDeckVisible(canvasElement, 4)
    expect(
      within(landbaseDeck).getByText(i18next.t('resources:中部海域'), { exact: false }),
    ).toBeVisible()
    expect(within(landbaseDeck).getByText(i18next.t('main:Sortie'))).toBeVisible()
    expect(within(landbaseDeck).getByText(i18next.t('main:Defense'))).toBeVisible()
    expect(landbaseDeck.querySelectorAll('.ship-tile')).toHaveLength(2)
  },
  render: (args) => (
    <Frame width={300}>
      <MiniShip {...args} />
    </Frame>
  ),
} satisfies Story

const setOverviewFleetDetail = (enabled: boolean) =>
  dispatch(
    createConfigAction({
      path: 'poi.appearance',
      value: { ...getStore('config.poi.appearance'), enableOverviewFleetDetail: enabled },
    }),
  )

// every fleet's stat bar is held to the tallest one's height; returns that height
const expectStatBarsAligned = async (canvasElement: HTMLElement) => {
  let tallest = 0
  await waitFor(() => {
    const heights = [0, 1, 2, 3].map((index) => {
      const stat = getDeck(canvasElement, index).querySelector<HTMLElement>('.fleet-stat')
      if (!stat?.firstElementChild) throw new Error(`fleet stat ${index} was not rendered`)
      return {
        bar: stat.getBoundingClientRect().height,
        content: stat.firstElementChild.getBoundingClientRect().height,
      }
    })
    tallest = Math.max(...heights.map(({ content }) => content))
    expect(tallest).toBeGreaterThan(0)
    for (const { bar } of heights) expect(bar).toBeCloseTo(tallest, 1)
  })
  return tallest
}

// Switching between the one-line and the detailed stat bar swaps the measured element; the
// shared height must follow the new one both ways instead of keeping the old layout's height.
export const ToggleOverviewFleetDetail = {
  parameters: {
    portState: createPresetPortState(multiFleetOverrides),
  },
  play: async ({ canvasElement }) => {
    try {
      const oneLine = await expectStatBarsAligned(canvasElement)

      setOverviewFleetDetail(true)
      await waitFor(() =>
        expect(canvasElement.querySelector('.fleet-stat .expedition-timer')).not.toBeNull(),
      )
      const detailed = await expectStatBarsAligned(canvasElement)
      expect(detailed).toBeGreaterThan(oneLine)

      setOverviewFleetDetail(false)
      await waitFor(() =>
        expect(canvasElement.querySelector('.fleet-stat .expedition-timer')).toBeNull(),
      )
      expect(await expectStatBarsAligned(canvasElement)).toBeCloseTo(oneLine, 1)
    } finally {
      setOverviewFleetDetail(false)
    }
  },
  render: (args) => (
    <Frame width={300}>
      <MiniShip {...args} />
    </Frame>
  ),
} satisfies Story

export const WithAvatarEnabled = {
  parameters: {
    portState: createPresetPortState({
      ...miniShipOverrides,
      config: { poi: { appearance: { avatar: true } } },
    }),
  },
  play: async ({ canvasElement }) => {
    const firstDeck = getDeck(canvasElement, 0)
    const avatars = firstDeck.querySelectorAll<HTMLImageElement>('img.ship-avatar')
    expect(avatars).toHaveLength(5)
    expect(avatars[0].closest('.ship-avatar-container')).toHaveAttribute('data-master-id', '330')

    await expectImagesLoaded(firstDeck, 'img.ship-avatar', 5)

    // At this width the name column stays visible alongside the portrait.
    expect(within(firstDeck).getByText(i18next.t('resources:秋月改'))).toBeVisible()
    expect(firstDeck.querySelectorAll('.ship-lv-avatar')).toHaveLength(0)
  },
  render: (args) => (
    <Frame width={300}>
      <MiniShip {...args} />
    </Frame>
  ),
} satisfies Story

export const EmptyFleet = {
  parameters: {
    portState: createPresetPortState(emptyFleetOverrides),
  },
  play: async ({ canvasElement }) => {
    const fleetButtons = getSwitchButtons(canvasElement)
    const landbaseButton = fleetButtons[4]
    expect(landbaseButton).toBeDisabled()

    const firstDeck = getDeck(canvasElement, 0)
    expect(firstDeck.querySelectorAll('.ship-tile')).toHaveLength(0)
    const stat = firstDeck.querySelector('.fleet-stat')
    expect(stat?.textContent).toContain(i18next.t('main:Unknown'))
    expect(stat?.textContent).toContain(i18next.t('main:FighterPowerShort'))
    expect(stat?.textContent).toContain(i18next.t('main:LOS'))

    const secondButton = fleetButtons[1]
    expect(secondButton).toBeInstanceOf(HTMLButtonElement)
    if (!(secondButton instanceof HTMLButtonElement)) return
    await userEvent.click(secondButton)
    await waitFor(() => expect(getStore('ui.activeFleetId')).toBe(1))
    const secondDeck = await expectDeckVisible(canvasElement, 1)
    expect(secondDeck.querySelectorAll('.ship-tile')).toHaveLength(0)
  },
  render: (args) => (
    <Frame width={300}>
      <MiniShip {...args} />
    </Frame>
  ),
} satisfies Story

export const LBViewMiniStory = {
  parameters: {
    portState: createPresetPortState({ ui: { activeFleetId: 4 } }),
  },
  play: async ({ canvasElement }) => {
    const landbaseDeck = await expectDeckVisible(canvasElement, 4)
    expect(
      within(landbaseDeck).getByText(i18next.t('resources:中部海域'), { exact: false }),
    ).toBeVisible()
    expect(within(landbaseDeck).getByText(i18next.t('main:Sortie'))).toBeVisible()
    expect(within(landbaseDeck).getByText(i18next.t('main:Defense'))).toBeVisible()
    expect(landbaseDeck.querySelectorAll('.ship-tile')).toHaveLength(2)

    const fleetButtons = getSwitchButtons(canvasElement)
    expect(fleetButtons[4]).toHaveClass('bp6-active')

    // Hovering a squadron slot opens the real plane Tooltip, including the
    // translated equipment name.
    const slot = landbaseDeck.querySelector('.slotitem-container')
    expect(slot).toBeInstanceOf(HTMLElement)
    if (slot instanceof HTMLElement) {
      await userEvent.hover(slot)
      await waitFor(() => {
        expect(
          within(document.body).getByText(i18next.t('resources:零式艦戦53型(岩本隊)')),
        ).toBeVisible()
      })
    }

    await expectImagesLoaded(landbaseDeck, '.slotitem-img', 8)
  },
  render: (args) => (
    <Frame width={300}>
      <MiniShip {...args} />
    </Frame>
  ),
} satisfies Story

const COMPACT_FRAME_WIDTH = 220
const WIDE_FRAME_WIDTH = 320

/**
 * Resize the real container instead of seeding a width that disagrees with the
 * rendered frame. Both widths stay clear of the 240px breakpoint, so the
 * debounced ResizeSensor cannot land exactly on the boundary and flip the
 * compact layout after the assertion (poi#2755).
 */
const CompactColumnsFixture = () => {
  const [wide, setWide] = React.useState(false)

  return (
    <div>
      <button type="button" onClick={() => setWide((value) => !value)}>
        {wide ? 'Compact width' : 'Wide width'}
      </button>
      <Frame width={wide ? WIDE_FRAME_WIDTH : COMPACT_FRAME_WIDTH}>
        <MiniShip editable={false} />
      </Frame>
    </div>
  )
}

export const CompactColumns = {
  parameters: {
    portState: createPresetPortState({
      ...miniShipOverrides,
      // Start on the compact side with the same width the frame renders. The
      // story then drives real resizes through the ResizeSensor.
      layout: { minishippane: { height: 360, width: COMPACT_FRAME_WIDTH } },
    }),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const compactDeck = getDeck(canvasElement, 0)
    expect(compactDeck.querySelectorAll('.ship-lv-avatar').length).toBeGreaterThan(0)
    expect(canvasElement.querySelectorAll('.ship-name')).toHaveLength(0)
    expect(within(compactDeck).getByText(hpText('12 / 98'))).toBeVisible()

    // Resize above the breakpoint and let the production ResizeSensor publish
    // the measured width before asserting the wide layout.
    await userEvent.click(canvas.getByRole('button', { name: 'Wide width' }))
    await waitFor(() => {
      expect(getStore('layout.minishippane.width')).toBeGreaterThanOrEqual(240)
      expect(canvasElement.querySelectorAll('.ship-name').length).toBeGreaterThan(0)
      expect(getDeck(canvasElement, 0).querySelectorAll('.ship-lv-avatar')).toHaveLength(0)
    })

    // Back below the breakpoint. Wait for the debounced measurement, then let
    // any queued entry arrive before re-asserting so a delayed resize cannot
    // move the panel past the compact breakpoint.
    await userEvent.click(canvas.getByRole('button', { name: 'Compact width' }))
    await waitFor(() => {
      expect(getStore('layout.minishippane.width')).toBeLessThan(240)
      expect(canvasElement.querySelectorAll('.ship-name')).toHaveLength(0)
    })
    await new Promise((resolve) => setTimeout(resolve, 200))
    expect(getStore('layout.minishippane.width')).toBeLessThan(240)

    const resizedDeck = getDeck(canvasElement, 0)
    expect(resizedDeck.querySelectorAll('.ship-lv-avatar').length).toBeGreaterThan(0)
    expect(canvasElement.querySelectorAll('.ship-name')).toHaveLength(0)
    expect(within(resizedDeck).getByText(hpText('12 / 98'))).toBeVisible()
  },
  render: () => <CompactColumnsFixture />,
} satisfies Story
