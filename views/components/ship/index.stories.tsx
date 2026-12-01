import type { Meta, StoryObj } from '@storybook/react-vite'

import React from 'react'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import { styled } from 'styled-components'
import { getStore } from 'views/create-store'
import i18next from 'views/env-parts/i18next'

import { createPresetPortState } from '../../../.storybook/fixtures/presets'
import { reactClass as ShipView } from './index'

const Frame = styled.div`
  height: 620px;
  width: 620px;
`

const meta = {
  component: ShipView,
  parameters: {
    layout: 'centered',
    portState: createPresetPortState({
      layout: { shippane: { height: 600, width: 600 } },
    }),
  },
  title: 'Ship/ShipView',
} satisfies Meta<typeof ShipView>

export default meta

type Story = StoryObj<typeof meta>

const getDeck = (canvasElement: HTMLElement, index: number): HTMLElement => {
  const deck = canvasElement.querySelectorAll('.ship-deck')[index]
  expect(deck).toBeInstanceOf(HTMLElement)
  if (!(deck instanceof HTMLElement)) throw new Error(`ship deck ${index} not rendered`)
  return deck
}

const clickFleet = async (canvasElement: HTMLElement, name: string, fleetId: number) => {
  await userEvent.click(within(canvasElement).getByRole('button', { name }))
  await waitFor(() => expect(getStore('ui.activeFleetId')).toBe(fleetId))
  await waitFor(() => {
    expect(getComputedStyle(getDeck(canvasElement, fleetId)).contentVisibility).toBe('visible')
  })
}

export const FleetAndLandBaseTabs = {
  parameters: {
    a11y: {
      // Production ship rows render icon-only progress bars and images without
      // names/alt and mute status text below AA contrast (poi#2750), while the
      // composed land-base deck and switch add unnamed progress bars, slot
      // images without alt text, and an unnamed button (poi#2756).
      test: 'todo',
    },
  },
  play: async ({ canvasElement }) => {
    const firstDeck = getDeck(canvasElement, 0)
    expect(await within(firstDeck).findByText(i18next.t('resources:秋月改'))).toBeVisible()
    expect(within(firstDeck).getByText(i18next.t('resources:大和改二'))).toBeVisible()
    expect(within(firstDeck).getByText(i18next.t('resources:赤城改二'))).toBeVisible()
    expect(within(firstDeck).getByText(i18next.t('resources:夕張改二特'))).toBeVisible()

    // Fleet names come from the port state as-is; the component does not
    // translate them.
    await clickFleet(canvasElement, '第二艦隊', 1)
    const secondDeck = getDeck(canvasElement, 1)
    expect(within(secondDeck).getByText(i18next.t('resources:吹雪改二'))).toBeVisible()
    expect(within(secondDeck).getByText(i18next.t('resources:伊19改'))).toBeVisible()

    await clickFleet(canvasElement, '第三艦隊', 2)
    expect(getDeck(canvasElement, 2).querySelectorAll('.ship-item')).toHaveLength(0)

    await clickFleet(canvasElement, '第四艦隊', 3)
    expect(getDeck(canvasElement, 3).querySelectorAll('.ship-item')).toHaveLength(0)

    const landbaseButton = Array.from(
      canvasElement.querySelectorAll('.fleet-name-button-container .bp6-button'),
    ).at(-1)
    expect(landbaseButton).toBeInstanceOf(HTMLElement)
    if (!(landbaseButton instanceof HTMLElement)) return
    await userEvent.click(landbaseButton)
    await waitFor(() => expect(getStore('ui.activeFleetId')).toBe(4))

    const landbaseDeck = getDeck(canvasElement, 4)
    await waitFor(() => expect(getComputedStyle(landbaseDeck).contentVisibility).toBe('visible'))
    const areaLabel = landbaseDeck.querySelector('.airbase-area')
    expect(areaLabel?.textContent).toContain(`[6] ${i18next.t('resources:中部海域')}`)
    expect(landbaseDeck.querySelectorAll('.ship-item')).toHaveLength(2)
    expect(within(landbaseDeck).getAllByText(i18next.t('main:Sortie')).length).toBeGreaterThan(0)
    expect(landbaseDeck.querySelectorAll('.equip-avatar').length).toBeGreaterThan(0)
  },
  render: () => (
    <Frame>
      <ShipView />
    </Frame>
  ),
} satisfies Story
