import type { Meta, StoryObj } from '@storybook/react-vite'

import React from 'react'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import { styled } from 'styled-components'
import i18next from 'views/env-parts/i18next'
import { AirbaseActionKind, PlaneCond, PlaneState } from 'views/utils/game-utils'

import { createMockAirbase } from '../../../.storybook/fixtures/builders'
import { createPresetPortState } from '../../../.storybook/fixtures/presets'
import { SquardRow } from './lbac-view'

const Frame = styled.div`
  width: 580px;
`

const expectEnglishMainLabel = (key: string) => {
  expect(i18next.getResource('en-US', 'main', key)).toBe(key)
}

const base = createMockAirbase({
  api_action_kind: AirbaseActionKind.Sortie,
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

const fatiguedAndDepletedBase = createMockAirbase({
  ...base,
  api_action_kind: AirbaseActionKind.Retreat,
  api_plane_info: [
    {
      api_cond: PlaneCond.Tired,
      api_count: 12,
      api_max_count: 21,
      api_slotid: 109,
      api_state: PlaneState.Ready,
    },
    {
      api_cond: PlaneCond.Fatigued,
      api_count: 8,
      api_max_count: 21,
      api_slotid: 110,
      api_state: PlaneState.Ready,
    },
    {
      api_cond: PlaneCond.Normal,
      api_count: 20,
      api_max_count: 32,
      api_slotid: 111,
      api_state: PlaneState.Relocating,
    },
    {
      api_cond: PlaneCond.Normal,
      api_count: 2,
      api_max_count: 12,
      api_slotid: 112,
      api_state: PlaneState.Ready,
    },
  ],
})

const portStateFor = (actionKind: AirbaseActionKind) =>
  createPresetPortState({
    info: {
      airbase: [{ ...base, api_action_kind: actionKind }],
    },
  })

const portStateWith = (airbase: typeof base) =>
  createPresetPortState({
    info: {
      airbase: [airbase],
    },
  })

const expectIconsLoaded = async (canvasElement: HTMLElement) => {
  const images = Array.from(canvasElement.querySelectorAll('img'))
  expect(images.length).toBeGreaterThan(0)
  for (const image of images) {
    expect(image.src.startsWith('file:')).toBe(false)
    await waitFor(() => {
      expect(image.complete).toBe(true)
      expect(image.naturalWidth).toBeGreaterThan(0)
    })
  }
}

const getStatusTag = (canvasElement: HTMLElement): HTMLElement => {
  const tag = canvasElement.querySelector('.landbase-status')
  expect(tag).toBeInstanceOf(HTMLElement)
  if (!(tag instanceof HTMLElement)) throw new Error('land-base status tag not rendered')
  return tag
}

const getSlotContainers = (canvasElement: HTMLElement): HTMLElement[] => {
  const containers = Array.from(canvasElement.querySelectorAll<HTMLElement>('.slotitem-container'))
  expect(containers).toHaveLength(4)
  return containers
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
    portState: portStateFor(AirbaseActionKind.Sortie),
  },
  title: 'Ship/LbacView',
} satisfies Meta<typeof SquardRow>

export default meta

type Story = StoryObj<typeof meta>

export const SortieMode = {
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

    const tag = getStatusTag(canvasElement)
    expect(tag).toHaveTextContent(i18next.t('main:Sortie'))
    expect(tag).toHaveClass('bp6-intent-danger')

    expect(canvasElement.querySelector('.ship-hp')?.textContent).toContain('175 / 200')
    expect(canvasElement.querySelector('.ship-name + .ship-lv')?.textContent).toContain('9 (7 + 2)')

    const containers = getSlotContainers(canvasElement)
    expect(containers.map((container) => container.getAttribute('data-onslot'))).toEqual([
      '21',
      '12',
      '20',
      '12',
    ])

    await userEvent.hover(containers[2])
    await waitFor(() => {
      // The equipment name comes from the resources namespace; use the same
      // locale lookup as production instead of hardcoding Japanese.
      expect(
        within(document.body).getByText(i18next.t('resources:天山一二型(村田隊)'), {
          exact: false,
        }),
      ).toBeVisible()
    })
  },
  render: renderRow,
} satisfies Story

export const AirDefenseMode = {
  parameters: {
    a11y: {
      // Same production LBAC slot icon / progress bar / tag contrast issues,
      // tracked in poi#2756.
      test: 'todo',
    },
    portState: portStateFor(AirbaseActionKind.Defense),
  },
  play: async ({ canvasElement }) => {
    await expectIconsLoaded(canvasElement)

    expectEnglishMainLabel('Defense')

    const tag = getStatusTag(canvasElement)
    expect(tag).toHaveTextContent(i18next.t('main:Defense'))
    expect(tag).toHaveClass('bp6-intent-warning')

    expect(getSlotContainers(canvasElement)).toHaveLength(4)
  },
  render: renderRow,
} satisfies Story

export const FatiguedAndDepleted = {
  parameters: {
    a11y: {
      // Same production LBAC slot icon / progress bar / tag contrast issues,
      // tracked in poi#2756.
      test: 'todo',
    },
    portState: portStateWith(fatiguedAndDepletedBase),
  },
  play: async ({ canvasElement }) => {
    await expectIconsLoaded(canvasElement)

    // Retreat keeps the third action tag covered while the squadron shows
    // fatigue glow, relocation opacity, and depleted slot counts.
    expectEnglishMainLabel('Retreat')

    const tag = getStatusTag(canvasElement)
    expect(tag).toHaveTextContent(i18next.t('main:Retreat'))
    expect(tag).toHaveClass('bp6-intent-primary')

    const containers = getSlotContainers(canvasElement)
    expect(containers.map((container) => container.getAttribute('data-onslot'))).toEqual([
      '12',
      '8',
      '20',
      '2',
    ])

    const tiredFilter = getComputedStyle(containers[0]).filter
    const fatiguedFilter = getComputedStyle(containers[1]).filter
    expect(tiredFilter).toContain('drop-shadow')
    expect(fatiguedFilter).toContain('drop-shadow')
    expect(tiredFilter).not.toBe(fatiguedFilter)
    expect(getComputedStyle(containers[2]).opacity).toBe('0.5')
  },
  render: renderRow,
} satisfies Story

export const CompactMode = {
  args: {
    compact: true,
    enableAvatar: true,
  },
  parameters: {
    a11y: {
      // Same production LBAC slot icon / progress bar / tag contrast issues,
      // plus the equipment avatar image has no alt text. Tracked in poi#2756.
      test: 'todo',
    },
    portState: portStateFor(AirbaseActionKind.Rest),
  },
  play: async ({ canvasElement }) => {
    await expectIconsLoaded(canvasElement)

    expectEnglishMainLabel('Rest')

    const tag = getStatusTag(canvasElement)
    expect(tag).toHaveTextContent(i18next.t('main:Rest'))
    expect(tag).toHaveClass('bp6-intent-success')

    const avatar = canvasElement.querySelector('.equip-avatar')
    expect(avatar).toBeInstanceOf(HTMLImageElement)
    if (avatar instanceof HTMLImageElement) {
      await waitFor(() => expect(avatar.naturalWidth).toBeGreaterThan(0))
    }

    // Compact mode hides the name/range/FP columns from the row, but hovering
    // the row reveals those values through the production tooltip.
    expect(canvasElement.querySelector('.ship-name')).toBeNull()
    expect(canvasElement.querySelector('.ship-lv')).toBeNull()

    const row = canvasElement.querySelector('.ship-item')
    expect(row).toBeInstanceOf(HTMLElement)
    if (!(row instanceof HTMLElement)) return
    await userEvent.hover(row)
    const baseName = base.api_name ?? ''
    expect(baseName).not.toBe('')
    await waitFor(() => {
      const tooltip = within(document.body)
      expect(tooltip.getByText(baseName)).toBeVisible()
      expect(tooltip.getByText(i18next.t('main:Range'), { exact: false })).toBeVisible()
      expect(tooltip.getByText(i18next.t('main:Fighter Power'), { exact: false })).toBeVisible()
    })
  },
  render: renderRow,
} satisfies Story
