import type { Meta, StoryObj } from '@storybook/react-vite'

import React from 'react'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import { styled } from 'styled-components'
import i18next from 'views/env-parts/i18next'
import { ConstructionDockState } from 'views/utils/game-utils'

import { createMockConstructionDock } from '../../../../.storybook/fixtures/builders'
import { createPresetPortState } from '../../../../.storybook/fixtures/presets'
import { ConstructionPanel } from './construction-panel'

const NOW = Date.now()

const Frame = styled.div`
  height: 180px;
  width: 760px;
`

// One dock of each state the panel is expected to handle: empty, a normal
// construction, a large-ship construction (1000+ fuel), and a finished build.
const mixedDocks = [
  createMockConstructionDock({ api_id: 1 }),
  createMockConstructionDock({
    api_complete_time: NOW + 7_200_000,
    api_complete_time_str: '2:00:00',
    api_created_ship_id: 594,
    api_id: 2,
    api_item1: 300,
    api_item2: 30,
    api_item3: 400,
    api_item4: 30,
    api_item5: 20,
    api_state: ConstructionDockState.Building,
  }),
  // Large ship construction: 1000+ fuel marks the dock as LSC in the panel.
  createMockConstructionDock({
    api_complete_time: NOW + 14_400_000,
    api_complete_time_str: '4:00:00',
    api_created_ship_id: 911,
    api_id: 3,
    api_item1: 1_000,
    api_item2: 1_000,
    api_item3: 1_000,
    api_item4: 1_000,
    api_item5: 100,
    api_state: ConstructionDockState.Building,
  }),
  createMockConstructionDock({
    api_complete_time: NOW - 60_000,
    api_complete_time_str: '0:00:00',
    api_created_ship_id: 330,
    api_id: 4,
    api_item1: 250,
    api_item2: 30,
    api_item3: 200,
    api_item4: 30,
    api_item5: 20,
    api_state: ConstructionDockState.Completed,
  }),
]

// A finished build is the only highlighted dock; the locked and empty rows
// keep the panel's other idle states visible in the same example.
const completedDocks = [
  createMockConstructionDock({
    api_complete_time: NOW - 60_000,
    api_complete_time_str: '0:00:00',
    api_created_ship_id: 330,
    api_id: 1,
    api_item1: 250,
    api_item2: 30,
    api_item3: 200,
    api_item4: 30,
    api_item5: 20,
    api_state: ConstructionDockState.Completed,
  }),
  createMockConstructionDock({ api_id: 2, api_state: ConstructionDockState.Locked }),
  createMockConstructionDock({ api_id: 3 }),
  createMockConstructionDock({ api_id: 4 }),
]

const emptyDocks = [1, 2, 3, 4].map((apiId) => createMockConstructionDock({ api_id: apiId }))

const mixedPortState = createPresetPortState({ info: { constructions: mixedDocks } })
const completedPortState = createPresetPortState({ info: { constructions: completedDocks } })
const emptyPortState = createPresetPortState({ info: { constructions: emptyDocks } })

const meta = {
  args: {
    editable: false,
  },
  component: ConstructionPanel,
  parameters: {
    layout: 'centered',
    portState: mixedPortState,
  },
  title: 'Main/ConstructionPanel',
} satisfies Meta<typeof ConstructionPanel>

export default meta

type Story = StoryObj<typeof meta>

const getCountdownTags = (canvasElement: HTMLElement) =>
  Array.from(canvasElement.querySelectorAll<HTMLElement>('.countdown-timer-label'))

const openDockTooltip = async (canvasElement: HTMLElement, dockIndex: number, name: string) => {
  const dock = canvasElement.querySelectorAll('.kdock-item-wrapper')[dockIndex]
  expect(dock).toBeInstanceOf(HTMLElement)
  if (!(dock instanceof HTMLElement)) return
  await userEvent.hover(dock)
  await waitFor(() => {
    const tooltip = document.querySelector('.bp6-tooltip')
    expect(tooltip).toBeInstanceOf(HTMLElement)
    if (!(tooltip instanceof HTMLElement)) throw new Error('construction tooltip not rendered')
    expect(within(tooltip).getByText(name)).toBeVisible()
  })
  return document.querySelector('.bp6-tooltip')
}

export const MixedDocks = {
  parameters: {
    a11y: {
      // Production avatars and material icons have no alt text (axe image-alt),
      // and the LSC tooltip title is #d9534f on the popover background, a
      // 3.22:1 contrast (axe color-contrast). Tracked in poi#2753.
      test: 'todo',
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    expect(canvasElement.querySelectorAll('.kdock-item-wrapper')).toHaveLength(4)

    expect(await canvas.findByText(i18next.t('main:Empty'))).toBeVisible()
    expect(await canvas.findByText(i18next.t('resources:赤城改二'))).toBeVisible()
    expect(await canvas.findByText(i18next.t('resources:大和改二'))).toBeVisible()
    expect(await canvas.findByText(i18next.t('resources:秋月改'))).toBeVisible()

    const countdownTags = getCountdownTags(canvasElement)
    expect(countdownTags).toHaveLength(3)
    expect(countdownTags[0]).toHaveClass('bp6-intent-primary')
    expect(countdownTags[1]).toHaveClass('bp6-intent-danger')
    expect(countdownTags[2]).toHaveClass('bp6-intent-success')
    // A completed dock is clamped to zero rather than showing a negative time.
    expect(countdownTags[2]).toHaveTextContent('00:00:00')

    const tooltip = await openDockTooltip(canvasElement, 2, i18next.t('resources:大和改二'))
    if (!(tooltip instanceof HTMLElement)) return
    const title = Array.from(tooltip.querySelectorAll('span')).find(
      (span) => span.textContent?.trim() === i18next.t('resources:大和改二'),
    )
    expect(title).toBeInstanceOf(HTMLElement)
    if (!(title instanceof HTMLElement)) return
    // LSC docks use a bold danger-coloured title in the production tooltip.
    expect(getComputedStyle(title).color).toBe('rgb(217, 83, 79)')
    expect(getComputedStyle(title).fontWeight).toBe('700')
  },
  render: (args) => (
    <Frame>
      <ConstructionPanel {...args} />
    </Frame>
  ),
} satisfies Story

export const AllEmpty = {
  parameters: {
    portState: emptyPortState,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    expect(await canvas.findAllByText(i18next.t('main:Empty'))).toHaveLength(4)
    expect(canvasElement.querySelectorAll('.empty-dock')).toHaveLength(4)
    expect(getCountdownTags(canvasElement)).toHaveLength(0)
  },
  render: (args) => (
    <Frame>
      <ConstructionPanel {...args} />
    </Frame>
  ),
} satisfies Story

export const CompletedHighlight = {
  parameters: {
    a11y: {
      // The completed dock renders its ship portrait without alt text
      // (axe image-alt). Tracked in poi#2753.
      test: 'todo',
    },
    portState: completedPortState,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    expect(canvasElement.querySelectorAll('.kdock-item-wrapper')).toHaveLength(4)

    expect(await canvas.findByText(i18next.t('resources:秋月改'))).toBeVisible()
    expect(await canvas.findByText(i18next.t('main:Locked'))).toBeVisible()
    expect(await canvas.findAllByText(i18next.t('main:Empty'))).toHaveLength(2)

    const countdownTags = getCountdownTags(canvasElement)
    expect(countdownTags).toHaveLength(1)
    expect(countdownTags[0]).toHaveTextContent('00:00:00')
    expect(countdownTags[0]).toHaveClass('bp6-intent-success')
  },
  render: (args) => (
    <Frame>
      <ConstructionPanel {...args} />
    </Frame>
  ),
} satisfies Story

export const EditableMode = {
  args: {
    editable: true,
  },
  parameters: {
    a11y: {
      // Production avatars and material icons have no alt text (axe image-alt);
      // the LSC tooltip title also fails colour contrast. Tracked in poi#2753.
      test: 'todo',
    },
  },
  play: async ({ canvasElement }) => {
    const card = canvasElement.querySelector('.bp6-card')
    expect(card).toBeInstanceOf(HTMLElement)
    expect(card).toHaveClass('bp6-interactive')
    expect(card).toHaveClass('bp6-elevation-2')
    expect(canvasElement.querySelectorAll('.kdock-item-wrapper')).toHaveLength(4)
    expect(await within(canvasElement).findByText(i18next.t('resources:赤城改二'))).toBeVisible()
    expect(getCountdownTags(canvasElement)).toHaveLength(3)
  },
  render: (args) => (
    <Frame>
      <ConstructionPanel {...args} />
    </Frame>
  ),
} satisfies Story
