import type { Meta, StoryObj } from '@storybook/react-vite'

import { expect, userEvent, waitFor, within } from 'storybook/test'
import i18next from 'views/env-parts/i18next'
import { ShipLabelStatus } from 'views/utils/game-utils'

import { createPresetPortState } from '../../../.storybook/fixtures/presets'
import { StatusLabel } from './statuslabel'

const meta = {
  component: StatusLabel,
  parameters: {
    layout: 'centered',
    portState: createPresetPortState(),
  },
  title: 'Ship/StatusLabel',
} satisfies Meta<typeof StatusLabel>

export default meta

type Story = StoryObj<typeof meta>

const hoverTag = async (canvasElement: HTMLElement, expected: string) => {
  const tag = canvasElement.querySelector('.bp6-tag')
  expect(tag).toBeInstanceOf(HTMLElement)
  if (!(tag instanceof HTMLElement)) return

  await userEvent.hover(tag)
  await waitFor(() => {
    expect(within(document.body).getByText(expected)).toBeVisible()
  })
}

export const ResupplyNeeded = {
  args: {
    label: [{ status: ShipLabelStatus.ResupplyNeeded }],
  },
  play: async ({ canvasElement }) => {
    await hoverTag(canvasElement, i18next.t('main:Resupply Needed'))
  },
} satisfies Story

export const ShipTag = {
  args: {
    label: [{ sallyArea: 1, status: ShipLabelStatus.ShipTag }],
  },
  play: async ({ canvasElement }) => {
    await hoverTag(canvasElement, 'Event Fleet - E-1')
  },
} satisfies Story

export const Repairing = {
  args: {
    label: [{ status: ShipLabelStatus.Repairing }],
  },
  play: async ({ canvasElement }) => {
    await hoverTag(canvasElement, i18next.t('main:Repairing'))
  },
} satisfies Story

export const MultipleLabels = {
  args: {
    label: [
      { status: ShipLabelStatus.Repairing },
      { status: ShipLabelStatus.ResupplyNeeded },
      { sallyArea: 2, status: ShipLabelStatus.ShipTag },
    ],
  },
} satisfies Story
