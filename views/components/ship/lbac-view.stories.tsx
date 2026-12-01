import type { Meta, StoryObj } from '@storybook/react-vite'

import React from 'react'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import { styled } from 'styled-components'
import i18next from 'views/env-parts/i18next'
import { PlaneCond, PlaneState } from 'views/utils/game-utils'

import { createMockAirbase } from '../../../.storybook/fixtures/builders'
import { createPresetPortState } from '../../../.storybook/fixtures/presets'
import { SquardRow } from './lbac-view'

const Frame = styled.div`
  width: 580px;
`

const base = createMockAirbase({
  api_action_kind: 1,
  api_area_id: 6,
  api_distance: { api_base: 7, api_bonus: 2 },
  api_name: '第一基地航空隊',
  api_nowhp: 175,
  api_plane_info: [
    {
      api_cond: PlaneCond.Normal,
      api_count: 21,
      api_max_count: 21,
      api_slotid: 109,
      api_state: PlaneState.Ready,
    },
    {
      api_cond: PlaneCond.Tired,
      api_count: 12,
      api_max_count: 21,
      api_slotid: 110,
      api_state: PlaneState.Ready,
    },
    {
      api_cond: PlaneCond.Normal,
      api_count: 20,
      api_max_count: 32,
      api_slotid: 111,
      api_state: PlaneState.Ready,
    },
    {
      api_cond: PlaneCond.Fatigued,
      api_count: 12,
      api_max_count: 12,
      api_slotid: 112,
      api_state: PlaneState.Relocating,
    },
  ],
  api_rid: 1,
})

const portStateFor = (actionKind: number) =>
  createPresetPortState({
    info: {
      airbase: [{ ...base, api_action_kind: actionKind }],
    },
  })

const expectIconsLoaded = async (canvasElement: HTMLElement) => {
  const images = Array.from(canvasElement.querySelectorAll('img'))
  expect(images.length).toBeGreaterThan(0)
  for (const image of images) {
    await waitFor(() => expect(image.naturalWidth).toBeGreaterThan(0))
  }
}

const renderRow = (args: React.ComponentProps<typeof SquardRow>) => (
  <Frame>
    <SquardRow {...args} />
  </Frame>
)

const meta = {
  args: {
    enableAvatar: false,
    squardId: 0,
  },
  component: SquardRow,
  parameters: {
    layout: 'centered',
    portState: portStateFor(1),
  },
  title: 'Ship/LbacView',
} satisfies Meta<typeof SquardRow>

export default meta

type Story = StoryObj<typeof meta>

export const Sortie = {
  parameters: {
    a11y: {
      // Production LBAC rows render icon-only slot images without alt text and a
      // coefficient-less HP ProgressBar, and the status tag uses a low-contrast
      // minimal intent. Tracked in poi#2756.
      test: 'todo',
    },
  },
  play: async ({ canvasElement }) => {
    await expectIconsLoaded(canvasElement)
    expect(await within(canvasElement).findByText(i18next.t('main:Sortie'))).toBeVisible()
    expect(canvasElement.querySelector('.ship-hp')?.textContent).toContain('175 / 200')
    expect(canvasElement.querySelector('.ship-name + .ship-lv')?.textContent).toContain('9 (7 + 2)')

    const containers = canvasElement.querySelectorAll('.slotitem-container')
    expect(containers).toHaveLength(4)
    expect(containers[2]?.getAttribute('data-onslot')).toBe('20')

    await userEvent.hover(containers[2])
    await waitFor(() => {
      expect(within(document.body).getByText(/天山/)).toBeVisible()
    })
  },
  render: renderRow,
} satisfies Story

export const Defense = {
  parameters: {
    a11y: {
      // Same production LBAC slot icon / progress bar / tag contrast issues,
      // tracked in poi#2756.
      test: 'todo',
    },
    portState: portStateFor(2),
  },
  play: async ({ canvasElement }) => {
    await expectIconsLoaded(canvasElement)
    expect(await within(canvasElement).findByText(i18next.t('main:Defense'))).toBeVisible()
  },
  render: renderRow,
} satisfies Story

export const Retreat = {
  parameters: {
    a11y: {
      // Same production LBAC slot icon / progress bar / tag contrast issues,
      // tracked in poi#2756.
      test: 'todo',
    },
    portState: portStateFor(3),
  },
  play: async ({ canvasElement }) => {
    await expectIconsLoaded(canvasElement)
    expect(await within(canvasElement).findByText(i18next.t('main:Retreat'))).toBeVisible()
  },
  render: renderRow,
} satisfies Story

export const Rest = {
  args: {
    enableAvatar: true,
  },
  parameters: {
    a11y: {
      // Same production LBAC slot icon / progress bar / tag contrast issues,
      // plus the equipment avatar image has no alt text. Tracked in poi#2756.
      test: 'todo',
    },
    portState: portStateFor(4),
  },
  play: async ({ canvasElement }) => {
    await expectIconsLoaded(canvasElement)
    expect(await within(canvasElement).findByText(i18next.t('main:Rest'))).toBeVisible()
    expect(canvasElement.querySelector('.equip-avatar')).toBeInstanceOf(HTMLImageElement)
  },
  render: renderRow,
} satisfies Story
