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

export const OASWEligible = {
  play: async ({ canvasElement }) => {
    // Akizuki Kai reaches the 100 ASW threshold with her sonar in the ex-slot.
    const badge = canvasElement.querySelector('.ship-oasw')
    expect(badge).toBeInstanceOf(HTMLElement)
    if (!(badge instanceof HTMLElement)) return

    const tag = badge.querySelector('.bp6-tag')
    expect(tag).toBeInstanceOf(HTMLElement)
    expect(tag).toHaveTextContent(i18next.t('main:OASW'))
    expect(tag).toHaveClass('bp6-intent-primary')

    // Product gap (poi#2775): unlike AACI and AAPB, the OASW badge has no
    // Tooltip in production (`oasw-indicator.tsx`), so there is no detail
    // popover to assert. Preserve the badge-only behaviour.
  },
} satisfies Story

export const OASWNotEligible = {
  args: {
    shipId: 3,
  },
  play: async ({ canvasElement }) => {
    // Akagi Kai Ni has no sonar or ASW aircraft equipped.
    expect(canvasElement.querySelector('.ship-oasw')).toBeNull()
    expect(within(canvasElement).queryByText(i18next.t('main:OASW'))).toBeNull()
  },
} satisfies Story
