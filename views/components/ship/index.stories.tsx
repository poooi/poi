import type { Meta, StoryObj } from '@storybook/react-vite'

import React from 'react'
import { expect, fireEvent, userEvent, waitFor, within } from 'storybook/test'
import { styled } from 'styled-components'
import { getStore } from 'views/create-store'
import { config } from 'views/env'
import i18next from 'views/env-parts/i18next'

import { createMockFleet } from '../../../.storybook/fixtures/builders'
import { createPresetPortState } from '../../../.storybook/fixtures/presets'
import { reactClass as ShipView } from './index'

const Frame = styled.div`
  height: 620px;
  width: 620px;
`

// Fleet names are user data from the game, not i18n keys.
const FLEET_NAMES = ['第一艦隊', '第二艦隊', '第三艦隊', '第四艦隊']

const SHIPPANE_LAYOUT = { shippane: { height: 600, width: 600 } }

const fourFleetsState = createPresetPortState({
  layout: SHIPPANE_LAYOUT,
  info: {
    fleets: [
      createMockFleet({
        api_id: 1,
        api_name: FLEET_NAMES[0],
        api_ship: [1, 2, 3, 4, -1, -1],
      }),
      createMockFleet({
        api_id: 2,
        api_name: FLEET_NAMES[1],
        api_ship: [5, 6, -1, -1, -1, -1],
      }),
      createMockFleet({
        api_id: 3,
        api_name: FLEET_NAMES[2],
        api_ship: [3, -1, -1, -1, -1, -1],
      }),
      createMockFleet({
        api_id: 4,
        api_name: FLEET_NAMES[3],
        api_ship: [4, -1, -1, -1, -1, -1],
      }),
    ],
  },
})

const combinedFleetState = createPresetPortState({
  layout: SHIPPANE_LAYOUT,
  sortie: {
    combinedFlag: 1,
  },
})

const meta = {
  component: ShipView,
  parameters: {
    layout: 'centered',
  },
  title: 'Ship/ShipView',
} satisfies Meta<typeof ShipView>

export default meta

type Story = StoryObj<typeof meta>

const getDeck = (canvasElement: HTMLElement, index: number): HTMLElement => {
  const deck = canvasElement.querySelectorAll('.ship-deck')[index]
  expect(deck).toBeInstanceOf(HTMLElement)
  if (!(deck instanceof HTMLElement)) throw new Error(`ship deck ${index} was not rendered`)
  return deck
}

const getSwitchButtons = (canvasElement: HTMLElement): HTMLButtonElement[] => {
  const buttons = canvasElement.querySelectorAll<HTMLButtonElement>(
    '.fleet-name-button-container .bp6-button',
  )
  // Four fleet tabs followed by the land-base tab.
  expect(buttons).toHaveLength(5)
  return Array.from(buttons)
}

const expectImagesLoaded = async (root: ParentNode) => {
  const images = Array.from(root.querySelectorAll<HTMLImageElement>('img'))
  expect(images.length).toBeGreaterThan(0)
  for (const image of images) {
    expect(image.src.startsWith('file:')).toBe(false)
    await waitFor(() => {
      expect(image.complete).toBe(true)
      expect(image.naturalWidth).toBeGreaterThan(0)
    })
  }
}

// Every deck stays mounted; only the active one is rendered, the rest have their ship list
// hidden by content-visibility rather than unmounted (the light stat bar stays laid out).
const deckVisibility = (deck: HTMLElement) =>
  deck.lastElementChild ? getComputedStyle(deck.lastElementChild).contentVisibility : undefined

// Every fleet's stat bar takes the tallest one's height, so the ship list starts at the same
// spot on every fleet tab however each bar wraps. Returns each bar's own content height.
const expectStatBarsAligned = async (canvasElement: HTMLElement) => {
  const measure = () =>
    [0, 1, 2, 3].map((index) => {
      const stat = getDeck(canvasElement, index).querySelector<HTMLElement>('.fleet-stat')
      if (!stat?.firstElementChild) throw new Error(`fleet stat ${index} was not rendered`)
      return {
        bar: stat.getBoundingClientRect().height,
        content: stat.firstElementChild.getBoundingClientRect().height,
      }
    })
  await waitFor(() => {
    const heights = measure()
    const tallest = Math.max(...heights.map(({ content }) => content))
    expect(tallest).toBeGreaterThan(0)
    for (const { bar } of heights) expect(bar).toBeCloseTo(tallest, 1)
  })
  return measure().map(({ content }) => content)
}

const expectActiveDeck = async (
  canvasElement: HTMLElement,
  activeIndex: number,
  timeout = 3000,
) => {
  expect(canvasElement.querySelectorAll('.ship-deck')).toHaveLength(5)
  await waitFor(
    () => {
      for (let index = 0; index < 5; index += 1) {
        expect(deckVisibility(getDeck(canvasElement, index))).toBe(
          index === activeIndex ? 'visible' : 'hidden',
        )
      }
    },
    { timeout },
  )
}

const clickFleet = async (canvasElement: HTMLElement, fleetId: number) => {
  await userEvent.click(within(canvasElement).getByRole('button', { name: FLEET_NAMES[fleetId] }))
  await waitFor(() => expect(getStore('ui.activeFleetId')).toBe(fleetId))
  await expectActiveDeck(canvasElement, fleetId)
}

const clickLandbase = async (canvasElement: HTMLElement) => {
  const buttons = getSwitchButtons(canvasElement)
  await userEvent.click(buttons[4])
  await waitFor(() => expect(getStore('ui.activeFleetId')).toBe(4))
  await expectActiveDeck(canvasElement, 4)
}

export const FourFleetsAndLBAC = {
  parameters: {
    portState: fourFleetsState,
  },
  play: async ({ canvasElement }) => {
    await expectActiveDeck(canvasElement, 0)
    await expectStatBarsAligned(canvasElement)

    const firstDeck = getDeck(canvasElement, 0)
    expect(within(firstDeck).getByText(i18next.t('resources:秋月改'))).toBeVisible()
    expect(within(firstDeck).getByText(i18next.t('resources:大和改二'))).toBeVisible()
    expect(within(firstDeck).getByText(i18next.t('resources:赤城改二'))).toBeVisible()
    expect(within(firstDeck).getByText(i18next.t('resources:夕張改二特'))).toBeVisible()
    await expectImagesLoaded(firstDeck)

    await clickFleet(canvasElement, 1)
    const secondDeck = getDeck(canvasElement, 1)
    expect(within(secondDeck).getByText(i18next.t('resources:吹雪改二'))).toBeVisible()
    expect(within(secondDeck).getByText(i18next.t('resources:伊19改'))).toBeVisible()
    expect(getDeck(canvasElement, 0).querySelector('.ship-item')).toBeInstanceOf(HTMLElement)

    await clickFleet(canvasElement, 2)
    const thirdDeck = getDeck(canvasElement, 2)
    expect(within(thirdDeck).getByText(i18next.t('resources:赤城改二'))).toBeVisible()
    expect(getDeck(canvasElement, 1).querySelector('.ship-item')).toBeInstanceOf(HTMLElement)

    await clickFleet(canvasElement, 3)
    const fourthDeck = getDeck(canvasElement, 3)
    expect(within(fourthDeck).getByText(i18next.t('resources:夕張改二特'))).toBeVisible()
    expect(getDeck(canvasElement, 2).querySelector('.ship-item')).toBeInstanceOf(HTMLElement)

    await clickLandbase(canvasElement)
    const landbaseDeck = getDeck(canvasElement, 4)
    expect(
      within(landbaseDeck).getByText(i18next.t('resources:中部海域'), { exact: false }),
    ).toBeVisible()
    expect(landbaseDeck.querySelectorAll('.ship-item')).toHaveLength(2)
    expect(within(landbaseDeck).getAllByText(i18next.t('main:Sortie')).length).toBeGreaterThan(0)
    expect(within(landbaseDeck).getAllByText(i18next.t('main:Defense')).length).toBeGreaterThan(0)
    await expectImagesLoaded(landbaseDeck)

    // Coming back to the flagship fleet proves the tab switch is reversible and
    // the land-base deck hides without being unmounted.
    await clickFleet(canvasElement, 0)
    expect(within(getDeck(canvasElement, 0)).getByText(i18next.t('resources:秋月改'))).toBeVisible()
    expect(getDeck(canvasElement, 4).querySelector('.ship-item')).toBeInstanceOf(HTMLElement)
  },
  render: () => (
    <Frame>
      <ShipView />
    </Frame>
  ),
} satisfies Story

export const CombinedFleet = {
  parameters: {
    portState: combinedFleetState,
  },
  play: async ({ canvasElement }) => {
    await expectActiveDeck(canvasElement, 0)

    const firstDeck = getDeck(canvasElement, 0)
    expect(within(firstDeck).getAllByText(i18next.t('main:ComFl')).length).toBeGreaterThan(0)
    await expectStatBarsAligned(canvasElement)
    expect(firstDeck.querySelectorAll('.combined-fleet-mark').length).toBeGreaterThan(0)

    // The escort fleet is part of the same combined fleet, so it keeps the marks.
    await clickFleet(canvasElement, 1)
    const secondDeck = getDeck(canvasElement, 1)
    expect(within(secondDeck).getAllByText(i18next.t('main:ComFl')).length).toBeGreaterThan(0)

    // A third fleet is not part of the combined fleet and has no combined values.
    await clickFleet(canvasElement, 2)
    const thirdDeck = getDeck(canvasElement, 2)
    expect(thirdDeck.querySelectorAll('.combined-fleet-mark')).toHaveLength(0)
  },
  render: () => (
    <Frame>
      <ShipView />
    </Frame>
  ),
} satisfies Story

const NarrowFrame = styled(Frame)`
  width: 300px;
`

// At this width the combined fleet's extra tag and totals wrap the first two fleets' stat bars
// onto more lines than the others; the ship lists must still start at the same height.
export const NarrowCombinedFleet = {
  parameters: {
    portState: combinedFleetState,
  },
  play: async ({ canvasElement }) => {
    await expectActiveDeck(canvasElement, 0)
    const contentHeights = await expectStatBarsAligned(canvasElement)
    expect(new Set(contentHeights.map(Math.round)).size).toBeGreaterThan(1)

    const listTop = (index: number) =>
      getDeck(canvasElement, index).querySelector('.ship-details')?.getBoundingClientRect().top
    const firstTop = listTop(0)
    await clickFleet(canvasElement, 2)
    expect(listTop(2)).toBeCloseTo(firstTop ?? 0, 1)
  },
  render: () => (
    <NarrowFrame>
      <ShipView />
    </NarrowFrame>
  ),
} satisfies Story

export const EmptyNotLoggedIn = {
  parameters: {
    // An empty preloaded state is the app's not-logged-in shape: no port data,
    // no fleets, no air bases.
    portState: {},
  },
  play: async ({ canvasElement }) => {
    expect(canvasElement.querySelectorAll('.ship-deck')).toHaveLength(5)
    expect(canvasElement.querySelectorAll('.ship-item')).toHaveLength(0)

    const buttons = getSwitchButtons(canvasElement)
    for (const button of buttons) {
      expect(button).toBeDisabled()
    }

    const firstDeck = getDeck(canvasElement, 0)
    const stat = firstDeck.querySelector('.fleet-stat')
    expect(stat?.textContent).toContain(i18next.t('main:Unknown'))
    expect(stat?.textContent).toContain(i18next.t('main:Fighter Power'))
    expect(stat?.textContent).toContain(i18next.t('main:LOS'))
  },
  render: () => (
    <Frame>
      <ShipView />
    </Frame>
  ),
} satisfies Story

export const WithContextMenuHint = {
  parameters: {
    portState: createPresetPortState({ layout: SHIPPANE_LAYOUT }),
  },
  play: async ({ canvasElement }) => {
    const firstDeck = getDeck(canvasElement, 0)
    const hintText = i18next.t('main:Right-click a ship for more options')
    expect(within(firstDeck).getByText(hintText)).toBeVisible()

    const dismiss = firstDeck.querySelector('.ship-context-menu-hint button')
    expect(dismiss).toBeInstanceOf(HTMLElement)
    if (!(dismiss instanceof HTMLElement)) throw new Error('hint dismiss button was not rendered')
    await userEvent.click(dismiss)
    await waitFor(() => expect(config.get('poi.misc.shipContextMenuHintDismissed')).toBe(true))
    await waitFor(() => expect(canvasElement.querySelector('.ship-context-menu-hint')).toBeNull())

    // The shared right-click menu is still available after dismissing the hint.
    const shipRow = firstDeck.querySelector('.ship-item[data-ship-id="1"]')
    expect(shipRow).toBeInstanceOf(HTMLElement)
    if (!(shipRow instanceof HTMLElement)) throw new Error('ship row 1 was not rendered')
    fireEvent.contextMenu(shipRow)
    let menu: HTMLElement | undefined
    await waitFor(() => {
      menu = Array.from(document.querySelectorAll<HTMLElement>('.bp6-menu')).find(
        (element) => element.getClientRects().length > 0,
      )
      expect(menu).toBeInstanceOf(HTMLElement)
    })
    if (!menu) throw new Error('context menu was not rendered')
    const contextMenu = menu
    await waitFor(() =>
      expect(within(contextMenu).getByText(i18next.t('resources:秋月改'))).toBeVisible(),
    )
    await waitFor(() =>
      expect(
        within(contextMenu).getByText(i18next.t('main:Search equipment for this ship')),
      ).toBeVisible(),
    )
  },
  render: () => (
    <Frame>
      <ShipView />
    </Frame>
  ),
} satisfies Story
