import type { Meta, StoryObj } from '@storybook/react-vite'

import { expect, within } from 'storybook/test'
import i18next from 'views/env-parts/i18next'

import { createPresetPortState } from '../../../.storybook/fixtures/presets'
import { AAPBIndicator } from './aapb-indicator'

// Akagi Kai Ni is a carrier and carries a 12cm30 rocket launcher in her fifth
// slot, which is the only equipment that enables anti-air barrage fire.
const akagiWithRocket = createPresetPortState({
  info: {
    ships: {
      3: {
        api_slot: [109, 110, 111, 112, 120],
      },
    },
  },
})

const meta = {
  args: {
    shipId: 3,
  },
  component: AAPBIndicator,
  parameters: {
    layout: 'centered',
    portState: akagiWithRocket,
  },
  title: 'Ship/Indicators/AAPB',
} satisfies Meta<typeof AAPBIndicator>

export default meta

type Story = StoryObj<typeof meta>

export const AAPBEligible = {
  play: async ({ canvasElement }) => {
    const tag = await within(canvasElement).findByText(i18next.t('main:AAPB'))
    expect(tag).toBeVisible()

    // the rate itself is in the ship card (ShipInfoCard stories)
    expect(tag.closest('.bp6-tag')).toHaveClass('bp6-intent-warning')
  },
} satisfies Story

export const AAPBNotEligible = {
  args: {
    shipId: 1,
  },
  parameters: {
    portState: createPresetPortState(),
  },
  play: async ({ canvasElement }) => {
    // Akizuki Kai has no rocket launcher, so the badge must stay absent.
    expect(canvasElement.querySelector('.ship-aapb')).toBeNull()
    expect(within(canvasElement).queryByText(i18next.t('main:AAPB'))).toBeNull()
  },
} satisfies Story
