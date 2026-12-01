import type { Meta, StoryObj } from '@storybook/react-vite'

import { expect, userEvent, waitFor, within } from 'storybook/test'
import i18next from 'views/env-parts/i18next'

import { createMockShipData } from '../../../.storybook/fixtures/builders'
import { MOCK_SHIP_IDS } from '../../../.storybook/fixtures/master-data'
import { createPresetPortState } from '../../../.storybook/fixtures/presets'
import { AACIIndicator } from './aaci-indicator'

const satsukiPortState = createPresetPortState({
  info: {
    ships: {
      7: createMockShipData({
        api_cond: 49,
        api_id: 7,
        api_lv: 98,
        api_maxhp: 44,
        api_nowhp: 44,
        api_ship_id: MOCK_SHIP_IDS.satsukiKaiNi,
        api_slot: [101, 107, 121, -1, -1],
        api_slotnum: 3,
        api_soku: 10,
      }),
    },
  },
})

const hoverTag = async (canvasElement: HTMLElement) => {
  const tag = canvasElement.querySelector('.ship-aaci .bp6-tag')
  expect(tag).toBeInstanceOf(HTMLElement)
  if (!(tag instanceof HTMLElement)) return
  await userEvent.hover(tag)
}

const meta = {
  args: {
    shipId: 1,
  },
  component: AACIIndicator,
  parameters: {
    layout: 'centered',
    portState: createPresetPortState(),
  },
  title: 'Ship/Indicators/AACI',
} satisfies Meta<typeof AACIIndicator>

export default meta

type Story = StoryObj<typeof meta>

export const SingleAACI = {
  play: async ({ canvasElement }) => {
    expect(await within(canvasElement).findByText(i18next.t('main:AACI'))).toBeVisible()
    await hoverTag(canvasElement)
    await waitFor(() => {
      expect(
        within(document.body).getByText(i18next.t('main:AACIType', { count: 1 })),
      ).toBeVisible()
    })
    expect(within(document.body).getByText(i18next.t('main:Shot down', { count: 7 }))).toBeVisible()
  },
} satisfies Story

export const MultipleAACIs = {
  args: {
    shipId: 7,
  },
  parameters: {
    portState: satsukiPortState,
  },
  play: async ({ canvasElement }) => {
    expect(await within(canvasElement).findByText(i18next.t('main:AACI'))).toBeVisible()
    await hoverTag(canvasElement)
    await waitFor(() => {
      expect(
        within(document.body).getByText(i18next.t('main:AACIType', { count: 8 })),
      ).toBeVisible()
    })
    expect(within(document.body).getByText(i18next.t('main:AACIType', { count: 18 }))).toBeVisible()
  },
} satisfies Story

export const NoAACI = {
  args: {
    shipId: 6,
  },
  play: async ({ canvasElement }) => {
    expect(canvasElement.querySelector('.ship-aaci')).toBeNull()
  },
} satisfies Story
