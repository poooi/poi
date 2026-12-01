import type { Meta, StoryObj } from '@storybook/react-vite'

import React from 'react'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import { styled } from 'styled-components'
import i18next from 'views/env-parts/i18next'

import { createMockFleet } from '../../../.storybook/fixtures/builders'
import { createPresetPortState } from '../../../.storybook/fixtures/presets'
import { FleetStat } from './fleet-stat'

const Frame = styled.div`
  width: 620px;
`

const carrierFleet = createPresetPortState({
  info: {
    fleets: [
      createMockFleet({
        api_id: 1,
        api_name: '第一艦隊',
        api_ship: [3, 1, 2, 4, 5, 6],
      }),
      createMockFleet({ api_id: 2, api_name: '第二艦隊' }),
      createMockFleet({ api_id: 3, api_name: '第三艦隊' }),
      createMockFleet({ api_id: 4, api_name: '第四艦隊' }),
    ],
  },
})

const meta = {
  args: {
    fleetId: 0,
  },
  component: FleetStat,
  parameters: {
    layout: 'centered',
    portState: createPresetPortState(),
  },
  title: 'Ship/FleetStat',
} satisfies Meta<typeof FleetStat>

export default meta

type Story = StoryObj<typeof meta>

export const RegularFleet = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    expect(await canvas.findByText(i18next.t('main:Slow'))).toBeVisible()
    expect(canvas.getByText('422')).toBeVisible()
    expect(canvas.getByText('317')).toBeVisible()
    expect(canvas.getByText('210')).toBeVisible()
    expect(canvas.getByText('387')).toBeVisible()
    expect(canvas.getByText('13.9')).toBeVisible()
    expect(canvasElement.querySelector('.expedition-timer')).toBeInstanceOf(HTMLElement)
    expect(canvas.getByText(i18next.t('main:Resting'))).toBeVisible()
  },
  render: (args) => (
    <Frame>
      <FleetStat {...args} />
    </Frame>
  ),
} satisfies Story

export const CarrierFleet = {
  parameters: {
    portState: carrierFleet,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    expect(await canvas.findByText(i18next.t('main:Slow'))).toBeVisible()

    // The fighter-power value is shown as a minimum because aircrew proficiency
    // gives the loadout a range; hovering reveals the exact bounds.
    const fighterPower = canvas.getByText(/^\d+\+$/)
    expect(fighterPower).toBeVisible()
    await userEvent.hover(fighterPower)
    await waitFor(() => {
      expect(
        within(document.body).getByText(new RegExp(i18next.t('main:Minimum FP'))),
      ).toBeVisible()
    })
    expect(within(document.body).getByText(new RegExp(i18next.t('main:Maximum FP')))).toBeVisible()
    expect(within(document.body).getByText(new RegExp(i18next.t('main:Basic FP')))).toBeVisible()
  },
  render: (args) => (
    <Frame>
      <FleetStat {...args} />
    </Frame>
  ),
} satisfies Story

export const ExpeditionFleet = {
  args: {
    fleetId: 1,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    expect(await canvas.findByText(i18next.t('main:Expedition'))).toBeVisible()
    const timer = canvasElement.querySelector('.expedition-timer')
    expect(timer).toBeInstanceOf(HTMLElement)
    expect(timer?.textContent).toMatch(/\d/)
  },
  render: (args) => (
    <Frame>
      <FleetStat {...args} />
    </Frame>
  ),
} satisfies Story
