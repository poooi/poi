import type { Meta, StoryObj } from '@storybook/react-vite'

import { expect, userEvent, waitFor, within } from 'storybook/test'
import i18next from 'views/env-parts/i18next'

import { createPresetPortState } from '../../../.storybook/fixtures/presets'
import { AAPBIndicator } from './aapb-indicator'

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

export const Active = {
  play: async ({ canvasElement }) => {
    const tag = await within(canvasElement).findByText(i18next.t('main:AAPB'))
    expect(tag).toBeVisible()

    await userEvent.hover(tag)
    await waitFor(() => {
      expect(within(document.body).getByText(/^\d+\.\d{2}%$/)).toBeVisible()
    })
  },
} satisfies Story

export const NotEquipped = {
  args: {
    shipId: 1,
  },
  play: async ({ canvasElement }) => {
    expect(canvasElement.querySelector('.ship-aapb')).toBeNull()
  },
} satisfies Story
