import type { Meta, StoryObj } from '@storybook/react-vite'

import { expect, within } from 'storybook/test'
import i18next from 'views/env-parts/i18next'

import { createMockShipData } from '../../../.storybook/fixtures/builders'
import { MOCK_SHIP_IDS } from '../../../.storybook/fixtures/master-data'
import { createPresetPortState } from '../../../.storybook/fixtures/presets'
import { ShipInfoCard } from './ship-info-card'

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

// Akagi Kai Ni with a 12cm30 rocket launcher, the only equipment that enables the barrage
const akagiWithRocket = createPresetPortState({
  info: {
    ships: {
      3: {
        api_slot: [109, 110, 111, 112, 120],
      },
    },
  },
})

const repairingState = createPresetPortState({
  info: {
    ships: {
      3: {
        api_ndock_time: 5_400_000,
      },
    },
  },
})

const meta = {
  args: {
    shipId: 1,
  },
  component: ShipInfoCard,
  parameters: {
    layout: 'centered',
    portState: createPresetPortState(),
  },
  title: 'Ship/ShipInfoCard',
} satisfies Meta<typeof ShipInfoCard>

export default meta

type Story = StoryObj<typeof meta>

const getCard = (canvasElement: HTMLElement): HTMLElement => {
  const card = canvasElement.querySelector('.ship-info-card')
  expect(card).toBeInstanceOf(HTMLElement)
  if (!(card instanceof HTMLElement)) throw new Error('ship card was not rendered')
  return card
}

export const AkizukiKai = {
  play: async ({ canvasElement }) => {
    const card = getCard(canvasElement)
    const canvas = within(card)

    expect(canvas.getByText(i18next.t('resources:秋月改'))).toBeVisible()
    expect(canvas.getByText(i18next.t('main:Lv', { level: 99 }))).toBeVisible()
    expect(card.textContent).toContain('37 / 37')
    expect(card.textContent).toContain('20 / 20')

    // two high-angle mounts and a radar: AACI type 1, shot down 7, modifier 1.7
    expect(canvas.getByText(i18next.t('main:AACIType', { count: 1 }))).toBeVisible()
    expect(canvas.getByText(i18next.t('main:Shot down', { count: 7 }))).toBeVisible()
    expect(canvas.getByText(i18next.t('main:Modifier', { count: 1.7 }))).toBeVisible()
    // the sonar in the ex-slot takes her to 105 ASW
    expect(canvas.getByText(i18next.t('main:OASW Eligible', { asw: 105 }))).toBeVisible()

    // at full HP there is no repair row, and the main panel's card lists no equipment
    expect(card.textContent).not.toContain(i18next.t('main:Repair Time'))
    expect(card.querySelector('.slotitems-mini')).toBeNull()
  },
} satisfies Story

export const StackedAACI = {
  args: {
    shipId: 7,
  },
  parameters: {
    portState: satsukiPortState,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(getCard(canvasElement))

    // Satsuki Kai Ni keeps the best generic kind and her own concentrated machine gun kind
    expect(canvas.getByText(i18next.t('main:AACIType', { count: 8 }))).toBeVisible()
    expect(canvas.getByText(i18next.t('main:Shot down', { count: 4 }))).toBeVisible()
    expect(canvas.getByText(i18next.t('main:AACIType', { count: 18 }))).toBeVisible()
    expect(canvas.getByText(i18next.t('main:Shot down', { count: 2 }))).toBeVisible()
  },
} satisfies Story

export const AAPBRate = {
  args: {
    shipId: 3,
  },
  parameters: {
    portState: akagiWithRocket,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(getCard(canvasElement))

    expect(canvas.getByText(i18next.t('main:AAPB'))).toBeVisible()
    // the computed rate, to two decimal places
    expect(canvas.getByText(/^\d+\.\d{2}%$/)).toBeVisible()
  },
} satisfies Story

export const Repairing = {
  args: {
    shipId: 3,
  },
  parameters: {
    portState: repairingState,
  },
  play: async ({ canvasElement }) => {
    const card = getCard(canvasElement)

    expect(card.textContent).toContain('60 / 81')
    expect(card.textContent).toContain(i18next.t('main:Repair Time'))
    expect(card.textContent).toContain('01:30:00')
    // no AACI, AAPB or OASW: the skills section is left out
    expect(card.querySelector('.ship-info-skills')).toBeNull()
  },
} satisfies Story

export const WithEquipment = {
  args: {
    showEquipment: true,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(getCard(canvasElement))

    expect(canvas.getByText(i18next.t('resources:13号対空電探改'))).toBeVisible()
    expect(canvas.getByText(i18next.t('resources:四式水中聴音機'))).toBeVisible()
  },
} satisfies Story

export const NoEquipmentFitted = {
  args: {
    shipId: 6,
    showEquipment: true,
  },
  parameters: {
    portState: createPresetPortState({
      info: { ships: { 6: { api_slot: [-1, -1, -1, -1, -1], api_slot_ex: 0 } } },
    }),
  },
  play: async ({ canvasElement }) => {
    const card = getCard(canvasElement)

    // nothing fitted: no equipment section, not even its divider
    expect(within(card).getByText(i18next.t('resources:伊19改'))).toBeVisible()
    expect(card.querySelector('.slotitems-mini')).toBeNull()
  },
} satisfies Story
