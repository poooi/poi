import type { Meta, StoryObj } from '@storybook/react-vite'

import React from 'react'
import { expect, within } from 'storybook/test'
import { styled } from 'styled-components'
import i18next from 'views/env-parts/i18next'

import { createPresetPortState } from '../../../.storybook/fixtures/presets'
import { ShipRow } from './ship-item'

const Frame = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 560px;
`

const meta = {
  args: {
    enableAvatar: true,
    shipId: 1,
  },
  component: ShipRow,
  parameters: {
    layout: 'centered',
    portState: createPresetPortState(),
  },
  title: 'Ship/ShipItem',
} satisfies Meta<typeof ShipRow>

export default meta

type Story = StoryObj<typeof meta>

export const AkizukiKai = {
  parameters: {
    a11y: {
      // Production ship rows render icon-only progress bars and images without names/alt,
      // and muted status text below AA contrast. Tracked in poi#2750.
      test: 'todo',
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    expect(await canvas.findByText(i18next.t('main:AACI'))).toBeVisible()
    expect(await canvas.findByText(i18next.t('main:OASW'))).toBeVisible()
    const images = Array.from(canvasElement.querySelectorAll('img'))
    expect(images.some((image) => image.src.startsWith('data:image/svg+xml'))).toBe(true)
  },
  render: (args) => (
    <Frame>
      <ShipRow {...args} />
    </Frame>
  ),
} satisfies Story

export const HeavyDamage = {
  args: {
    shipId: 2,
  },
  parameters: {
    a11y: {
      // Production ship rows render icon-only progress bars and images without names/alt,
      // and muted status text below AA contrast. Tracked in poi#2750.
      test: 'todo',
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    expect(await canvas.findByText('12 / 98')).toBeVisible()
    expect(await canvas.findByText('大和改二')).toBeVisible()
  },
  render: (args) => (
    <Frame>
      <ShipRow {...args} />
    </Frame>
  ),
} satisfies Story

export const InRepair = {
  args: {
    shipId: 3,
  },
  parameters: {
    a11y: {
      // Production ship rows render icon-only progress bars and images without names/alt,
      // and muted status text below AA contrast. Tracked in poi#2750.
      test: 'todo',
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    expect(await canvas.findByText('60 / 81')).toBeVisible()
    expect(canvasElement.querySelector('.status-label .bp6-tag')).toBeInstanceOf(HTMLElement)
  },
  render: (args) => (
    <Frame>
      <ShipRow {...args} />
    </Frame>
  ),
} satisfies Story

export const FleetOverview = {
  parameters: {
    a11y: {
      // Production ship rows render icon-only progress bars and images without names/alt,
      // and muted status text below AA contrast. Tracked in poi#2750.
      test: 'todo',
    },
  },
  render: () => (
    <Frame>
      {[1, 2, 3, 4, 5, 6].map((shipId) => (
        <ShipRow key={shipId} shipId={shipId} enableAvatar compact />
      ))}
    </Frame>
  ),
} satisfies Story
