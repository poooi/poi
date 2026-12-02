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

const hoverAACITag = async (canvasElement: HTMLElement) => {
  const tag = canvasElement.querySelector('.ship-aaci .bp6-tag')
  expect(tag).toBeInstanceOf(HTMLElement)
  if (!(tag instanceof HTMLElement)) throw new Error('AACI tag not rendered')
  await userEvent.hover(tag)
}

const expectTooltipText = async (text: string) => {
  await waitFor(() => {
    expect(within(document.body).getByText(text)).toBeVisible()
  })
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

    await hoverAACITag(canvasElement)

    // Akizuki Kai with two high-angle mounts and a radar triggers type 1:
    // fixed shot-down bonus 7, modifier 1.7.
    await expectTooltipText(i18next.t('main:AACIType', { count: 1 }))
    expect(within(document.body).getByText(i18next.t('main:Shot down', { count: 7 }))).toBeVisible()
    expect(
      within(document.body).getByText(i18next.t('main:Modifier', { count: 1.7 })),
    ).toBeVisible()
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
    expect(await within(canvasElement).findByText(i18next.t('main:AACI'))).toBeVisible()

    await hoverAACITag(canvasElement)

    // Satsuki Kai Ni keeps the best generic type and her own concentrated-
    // machine-gun type, so the tooltip stacks two entries.
    await expectTooltipText(i18next.t('main:AACIType', { count: 8 }))
    expect(within(document.body).getByText(i18next.t('main:Shot down', { count: 4 }))).toBeVisible()
    expect(within(document.body).getByText(i18next.t('main:AACIType', { count: 18 }))).toBeVisible()
    expect(within(document.body).getByText(i18next.t('main:Shot down', { count: 2 }))).toBeVisible()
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
