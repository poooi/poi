import type { Meta, StoryObj } from '@storybook/react-vite'

import { expect, userEvent, waitFor, within } from 'storybook/test'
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

    if (!(tag instanceof HTMLElement)) return
    await userEvent.hover(tag)
    await waitFor(() => {
      expect(
        within(document.body).getByText(i18next.t('main:OASW Eligible', { asw: 105 })),
      ).toBeVisible()
    })
  },
} satisfies Story

export const OASWNotEligible = {
  args: {
    shipId: 3,
  },
  play: async ({ canvasElement }) => {
    // Akagi Kai Ni has no sonar or ASW aircraft equipped, so the badge and its
    // hover detail stay absent.
    expect(canvasElement.querySelector('.ship-oasw')).toBeNull()
    expect(within(canvasElement).queryByText(i18next.t('main:OASW'))).toBeNull()
    expect(
      within(document.body).queryByText(i18next.t('main:OASW Eligible', { asw: 0 })),
    ).toBeNull()
  },
} satisfies Story
