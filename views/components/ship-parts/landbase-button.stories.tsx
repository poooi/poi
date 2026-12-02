import type { Meta, StoryObj } from '@storybook/react-vite'

import React from 'react'
import { expect, userEvent, waitFor } from 'storybook/test'
import { styled } from 'styled-components'
import i18next from 'views/env-parts/i18next'
import { AirbaseActionKind, PlaneCond, PlaneState } from 'views/utils/game-utils'

import { createMockAirbase } from '../../../.storybook/fixtures/builders'
import { createPresetPortState } from '../../../.storybook/fixtures/presets'
import { LandbaseButton } from './landbase-button'

const Frame = styled.div`
  width: 160px;
`

const Row = styled.div`
  display: flex;
  gap: 12px;
  width: 180px;
`

const readyBase = createMockAirbase({
  api_action_kind: AirbaseActionKind.Sortie,
  api_area_id: 6,
  api_name: '第一基地航空隊',
  api_plane_info: [
    {
      api_cond: PlaneCond.Normal,
      api_count: 21,
      api_max_count: 21,
      api_slotid: 109,
      api_state: PlaneState.Ready,
    },
    {
      api_cond: PlaneCond.Normal,
      api_count: 21,
      api_max_count: 21,
      api_slotid: 110,
      api_state: PlaneState.Ready,
    },
  ],
  api_rid: 1,
})

const needsSupplyBase = createMockAirbase({
  api_action_kind: AirbaseActionKind.Sortie,
  api_area_id: 6,
  api_name: '第二基地航空隊',
  api_plane_info: [
    {
      api_cond: PlaneCond.Normal,
      api_count: 10,
      api_max_count: 21,
      api_slotid: 109,
      api_state: PlaneState.Ready,
    },
    {
      api_cond: PlaneCond.Normal,
      api_count: 21,
      api_max_count: 21,
      api_slotid: 110,
      api_state: PlaneState.Ready,
    },
  ],
  api_rid: 2,
})

const fatiguedBase = createMockAirbase({
  api_action_kind: AirbaseActionKind.Sortie,
  api_area_id: 6,
  api_name: '第三基地航空隊',
  api_plane_info: [
    {
      api_cond: PlaneCond.Tired,
      api_count: 21,
      api_max_count: 21,
      api_slotid: 109,
      api_state: PlaneState.Ready,
    },
    {
      api_cond: PlaneCond.Fatigued,
      api_count: 21,
      api_max_count: 21,
      api_slotid: 110,
      api_state: PlaneState.Ready,
    },
  ],
  api_rid: 3,
})

const relocatingBase = createMockAirbase({
  api_action_kind: AirbaseActionKind.Sortie,
  api_area_id: 6,
  api_name: '第四基地航空隊',
  api_plane_info: [
    {
      api_cond: PlaneCond.Normal,
      api_count: 21,
      api_max_count: 21,
      api_slotid: 109,
      api_state: PlaneState.Relocating,
    },
  ],
  api_rid: 4,
})

const emptyBase = createMockAirbase({
  api_action_kind: AirbaseActionKind.Sortie,
  api_area_id: 6,
  api_name: '第五基地航空隊',
  api_plane_info: [
    {
      api_cond: PlaneCond.Normal,
      api_count: 0,
      api_max_count: 0,
      api_slotid: 109,
      api_state: PlaneState.Empty,
    },
  ],
  api_rid: 5,
})

const readyPortState = createPresetPortState({
  info: {
    airbase: [readyBase],
  },
})

const needsSupplyPortState = createPresetPortState({
  info: {
    airbase: [needsSupplyBase],
  },
})

const mixedPortState = createPresetPortState({
  info: {
    airbase: [readyBase, needsSupplyBase, fatiguedBase, relocatingBase, emptyBase],
  },
})

const InteractiveLandbaseButton = (args: React.ComponentProps<typeof LandbaseButton>) => {
  const [activeFleetId, setActiveFleetId] = React.useState(args.activeFleetId)
  return (
    <Frame>
      <LandbaseButton {...args} activeFleetId={activeFleetId} onClick={() => setActiveFleetId(4)} />
    </Frame>
  )
}

const InteractiveLandbaseButtons = () => {
  const [activeFleetId, setActiveFleetId] = React.useState(3)
  return (
    <Row>
      <LandbaseButton
        activeFleetId={activeFleetId}
        fleetId={2}
        onClick={() => setActiveFleetId(2)}
      />
      <LandbaseButton
        activeFleetId={activeFleetId}
        fleetId={3}
        onClick={() => setActiveFleetId(3)}
      />
      <LandbaseButton
        activeFleetId={activeFleetId}
        disabled
        fleetId={4}
        onClick={() => undefined}
      />
    </Row>
  )
}

const renderButton = (args: React.ComponentProps<typeof LandbaseButton>) => (
  <Frame>
    <LandbaseButton {...args} />
  </Frame>
)

const getButton = (canvasElement: HTMLElement): HTMLElement => {
  const button = canvasElement.querySelector('.bp6-button')
  expect(button).toBeInstanceOf(HTMLElement)
  if (!(button instanceof HTMLElement)) throw new Error('land-base button not rendered')
  return button
}

const getButtons = (canvasElement: HTMLElement): HTMLElement[] => {
  const buttons = Array.from(canvasElement.querySelectorAll<HTMLElement>('.bp6-button'))
  expect(buttons).toHaveLength(3)
  return buttons
}

const getTooltipLabels = (): string[] =>
  Array.from(document.body.querySelectorAll('.airbase-state-label')).map(
    (label) => label.textContent ?? '',
  )

// Production renders these labels through <Trans>. The en-US locale is missing
// the Fatigued / Relocating entries, so react-i18next leaves the namespaced key
// in the DOM there; other locales translate it. Mirror that lookup so the
// assertion stays locale-safe without hiding the missing-translation gap.
const mainLabel = (key: string): string =>
  i18next.exists(`main:${key}`) ? i18next.t(`main:${key}`) : `main:${key}`

const meta = {
  args: {
    activeFleetId: 0,
    fleetId: 4,
    onClick: () => undefined,
  },
  component: LandbaseButton,
  parameters: {
    layout: 'centered',
    portState: readyPortState,
  },
  title: 'Ship/LandbaseButton',
} satisfies Meta<typeof LandbaseButton>

export default meta

type Story = StoryObj<typeof meta>

export const Available = {
  parameters: {
    a11y: {
      // The production land-base switch is an icon-only Blueprint Button with
      // no accessible name (button-name); the icon is decorative. Tracked in
      // poi#2756.
      test: 'todo',
    },
  },
  play: async ({ canvasElement }) => {
    const button = getButton(canvasElement)

    await userEvent.hover(button)
    await waitFor(() => {
      const labels = getTooltipLabels()
      expect(labels).toContain(mainLabel('Ready'))
    })
    // The area name comes from the resources namespace; keep the active locale
    // in the expectation instead of hardcoding Japanese.
    expect(document.body.textContent).toContain(`[6] ${i18next.t('resources:中部海域')}`)

    await userEvent.click(button)
    await waitFor(() => expect(button).toHaveClass('bp6-active'))
  },
  render: InteractiveLandbaseButton,
} satisfies Story

export const Active = {
  args: {
    activeFleetId: 4,
  },
  parameters: {
    a11y: {
      // Same production icon-only button issue as Available (button-name),
      // tracked in poi#2756.
      test: 'todo',
    },
  },
  play: async ({ canvasElement }) => {
    const button = getButton(canvasElement)
    expect(button).toHaveClass('bp6-active')
    expect(button).toHaveClass('bp6-intent-success')
  },
  render: renderButton,
} satisfies Story

export const NeedsSupply = {
  parameters: {
    a11y: {
      // Same production icon-only button issue as Available (button-name),
      // tracked in poi#2756.
      test: 'todo',
    },
    portState: needsSupplyPortState,
  },
  play: async ({ canvasElement }) => {
    const button = getButton(canvasElement)
    expect(button).toHaveClass('bp6-intent-warning')

    await userEvent.hover(button)
    await waitFor(() => {
      expect(getTooltipLabels()).toContain(mainLabel('Resupply Needed'))
    })
  },
  render: renderButton,
} satisfies Story

export const LandbaseButtonStates = {
  parameters: {
    a11y: {
      // Same production icon-only button issue as Available (button-name),
      // tracked in poi#2756.
      test: 'todo',
    },
    portState: mixedPortState,
  },
  play: async ({ canvasElement }) => {
    const buttons = getButtons(canvasElement)

    // The gallery keeps available, active, and disabled button states visible
    // at once. The aggregate intent is danger because one squadron is fatigued.
    expect(buttons[0]).not.toHaveClass('bp6-active')
    expect(buttons[1]).toHaveClass('bp6-active')
    expect(buttons[0]).toHaveClass('bp6-intent-danger')
    expect(buttons[2]).toBeDisabled()

    await userEvent.hover(buttons[0])
    await waitFor(() => {
      const labels = getTooltipLabels()
      expect(labels).toContain(mainLabel('Ready'))
      expect(labels).toContain(mainLabel('Resupply Needed'))
      expect(labels).toContain(mainLabel('Fatigued'))
      expect(labels).toContain(mainLabel('Relocating'))
      expect(labels).toContain(mainLabel('Empty Slot'))
    })
    expect(document.body.textContent).toContain(`[6] ${i18next.t('resources:中部海域')}`)

    await userEvent.click(buttons[0])
    await waitFor(() => {
      expect(buttons[0]).toHaveClass('bp6-active')
      expect(buttons[1]).not.toHaveClass('bp6-active')
    })
  },
  render: () => <InteractiveLandbaseButtons />,
} satisfies Story
