import type { Meta, StoryObj } from '@storybook/react-vite'

import { expect, within } from 'storybook/test'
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
    // Akizuki Kai with two high-angle mounts and a radar triggers type 1; the kinds are
    // listed in the ship card (ShipInfoCard stories), the tag only flags them.
    const tag = await within(canvasElement).findByText(i18next.t('main:AACI'))
    expect(tag).toBeVisible()
    expect(tag.closest('.bp6-tag')).toHaveClass('bp6-intent-warning')
  },
} satisfies Story

export const MultipleStackedAACI = {
  args: {
    shipId: 7,
  },
  parameters: {
    portState: satsukiPortState,
  },
  play: async ({ canvasElement }) => {
    // Satsuki Kai Ni triggers two kinds, still flagged by one tag.
    expect(await within(canvasElement).findAllByText(i18next.t('main:AACI'))).toHaveLength(1)
  },
} satisfies Story

export const NotEligible = {
  args: {
    shipId: 6,
  },
  play: async ({ canvasElement }) => {
    // I-19 Kai is a submarine and cannot perform any anti-air cut-in.
    expect(canvasElement.querySelector('.ship-aaci')).toBeNull()
    expect(within(canvasElement).queryByText(i18next.t('main:AACI'))).toBeNull()
  },
} satisfies Story
