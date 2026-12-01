import type { Meta, StoryObj } from '@storybook/react-vite'

import React from 'react'
import { expect, userEvent, waitFor } from 'storybook/test'
import { styled } from 'styled-components'
import i18next from 'views/env-parts/i18next'
import { PlaneCond, PlaneState } from 'views/utils/game-utils'

import { createMockAirbase } from '../../../.storybook/fixtures/builders'
import { createPresetPortState } from '../../../.storybook/fixtures/presets'
import { LandbaseButton } from './landbase-button'

const Frame = styled.div`
  width: 160px;
`

const needsSupplyPortState = createPresetPortState({
  info: {
    airbase: [
      createMockAirbase({
        api_action_kind: 1,
        api_area_id: 6,
        api_name: '第一基地航空隊',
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
        api_rid: 1,
      }),
    ],
  },
})

const renderButton = (args: React.ComponentProps<typeof LandbaseButton>) => (
  <Frame>
    <LandbaseButton {...args} />
  </Frame>
)

const InteractiveLandbaseButton = (args: React.ComponentProps<typeof LandbaseButton>) => {
  const [activeFleetId, setActiveFleetId] = React.useState(args.activeFleetId)
  return (
    <Frame>
      <LandbaseButton {...args} activeFleetId={activeFleetId} onClick={() => setActiveFleetId(4)} />
    </Frame>
  )
}

const meta = {
  args: {
    activeFleetId: 0,
    fleetId: 4,
    onClick: () => undefined,
  },
  component: LandbaseButton,
  parameters: {
    layout: 'centered',
    portState: createPresetPortState(),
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
    const button = canvasElement.querySelector('.bp6-button')
    expect(button).toBeInstanceOf(HTMLElement)
    if (!(button instanceof HTMLElement)) return

    await userEvent.hover(button)
    // The area name comes from the resources namespace; keep the active locale
    // in the expectation instead of hardcoding Japanese.
    await waitFor(() => {
      expect(document.body.textContent).toContain(`[6] ${i18next.t('resources:中部海域')}`)
    })
    expect(document.body.querySelectorAll('.airbase-state-label').length).toBeGreaterThan(0)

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
    const button = canvasElement.querySelector('.bp6-button')
    expect(button).toHaveClass('bp6-active')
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
    const button = canvasElement.querySelector('.bp6-button')
    expect(button).toBeInstanceOf(HTMLElement)
    if (!(button instanceof HTMLElement)) return

    await userEvent.hover(button)
    await waitFor(() => {
      const labels = Array.from(document.body.querySelectorAll('.airbase-state-label'))
      expect(
        labels.some((label) => label.textContent?.includes(i18next.t('main:Resupply Needed'))),
      ).toBe(true)
    })
  },
  render: renderButton,
} satisfies Story
