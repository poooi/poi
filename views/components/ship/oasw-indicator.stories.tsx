import type { Meta, StoryObj } from '@storybook/react-vite'

import { expect, within } from 'storybook/test'
import i18next from 'views/env-parts/i18next'

import { createPresetPortState } from '../../../.storybook/fixtures/presets'
import { OASWIndicator } from './oasw-indicator'

const meta = {
  args: {
    shipId: 1,
  },
  component: OASWIndicator,
  parameters: {
    layout: 'centered',
    portState: createPresetPortState(),
  },
  title: 'Ship/Indicators/OASW',
} satisfies Meta<typeof OASWIndicator>

export default meta

type Story = StoryObj<typeof meta>

export const Active = {
  play: async ({ canvasElement }) => {
    // Akizuki Kai reaches the 100 ASW threshold with her sonar in the ex-slot.
    expect(await within(canvasElement).findByText(i18next.t('main:OASW'))).toBeVisible()
  },
} satisfies Story

export const NotEligible = {
  args: {
    shipId: 3,
  },
  play: async ({ canvasElement }) => {
    expect(canvasElement.querySelector('.ship-oasw')).toBeNull()
  },
} satisfies Story
