import type { Meta, StoryObj } from '@storybook/react-vite'

import React from 'react'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import { styled } from 'styled-components'
import { getStore } from 'views/create-store'
import i18next from 'views/env-parts/i18next'

import { createPresetPortState } from '../../../../.storybook/fixtures/presets'
import { AdmiralPanel } from './admiral-panel'

const Frame = styled.div`
  height: 180px;
  width: 760px;
`

const openCountdownTooltip = async (canvasElement: HTMLElement) => {
  const tag = canvasElement.querySelector('.teitoku-timer .bp6-tag')
  expect(tag).toBeInstanceOf(HTMLElement)
  if (!(tag instanceof HTMLElement)) return
  await userEvent.hover(tag)
  await waitFor(() => {
    expect(within(document.body).getByText(i18next.t('main:Next Practice'))).toBeVisible()
  })
}

const meta = {
  component: AdmiralPanel,
  parameters: {
    layout: 'centered',
    portState: createPresetPortState(),
  },
  title: 'Main/AdmiralPanel',
} satisfies Meta<typeof AdmiralPanel>

export default meta

type Story = StoryObj<typeof meta>

export const Default = {
  parameters: {
    a11y: {
      // Production SearchControl renders an icon-only button without an accessible name.
      // Tracked in poi#2750.
      test: 'todo',
    },
  },
  play: async ({ canvasElement }) => {
    expect(getStore('info.basic.api_level')).toBe(120)
    await openCountdownTooltip(canvasElement)
  },
  render: () => (
    <Frame>
      <AdmiralPanel />
    </Frame>
  ),
} satisfies Story

export const CapacityWarning = {
  parameters: {
    a11y: {
      // Production SearchControl renders an icon-only button without an accessible name.
      // Tracked in poi#2750.
      test: 'todo',
    },
    portState: createPresetPortState({
      config: {
        poi: {
          mapStartCheck: {
            item: { enable: true, minFreeSlots: 10 },
            ship: { enable: true, minFreeSlots: 4 },
          },
        },
      },
      info: {
        basic: {
          api_level: 120,
          api_max_chara: 8,
          api_max_slotitem: 130,
        },
      },
    }),
  },
  render: () => (
    <Frame>
      <AdmiralPanel />
    </Frame>
  ),
} satisfies Story

export const NotLoggedIn = {
  parameters: {
    a11y: {
      // Production SearchControl renders an icon-only button without an accessible name.
      // Tracked in poi#2750.
      test: 'todo',
    },
    portState: createPresetPortState({ info: { basic: { api_level: -1 } } }),
  },
  play: async ({ canvasElement }) => {
    expect(within(canvasElement).getByText(i18next.t('main:Admiral [Not logged in]'))).toBeVisible()
  },
  render: () => (
    <Frame>
      <AdmiralPanel />
    </Frame>
  ),
} satisfies Story
