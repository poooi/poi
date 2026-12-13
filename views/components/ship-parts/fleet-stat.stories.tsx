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

// The non-mini layout renders exactly one .fleet-stat-item per statistic:
// Speed, Lv, FP, ASW, AA, Fighter Power, LOS, Resting/Expedition.
const STAT_INDEX = {
  aa: 4,
  asw: 3,
  fighterPower: 5,
  fp: 2,
  los: 6,
  lv: 1,
  speed: 0,
  timer: 7,
} as const

const getStatItems = (canvasElement: HTMLElement): HTMLElement[] => {
  const items = Array.from(canvasElement.querySelectorAll<HTMLElement>('.fleet-stat-item'))
  expect(items).toHaveLength(Object.keys(STAT_INDEX).length)
  return items
}

const getStatValue = (items: HTMLElement[], index: number): HTMLElement => {
  const value = items[index]?.querySelector('.fleet-stat-value')
  expect(value).toBeInstanceOf(HTMLElement)
  if (!(value instanceof HTMLElement)) throw new Error(`stat ${index} is missing a value`)
  return value
}

// Tooltip attaches its handlers to the inner <span>; hover that rather than
// the row wrapper so the popover actually opens.
const getStatTooltipTarget = (items: HTMLElement[], index: number): HTMLElement => {
  const value = getStatValue(items, index)
  return value.querySelector('span') ?? value
}

const expectTooltipToContain = async (text: string) => {
  await waitFor(() => {
    expect(within(document.body).getByText(text, { exact: false })).toBeVisible()
  })
}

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

export const StandardSurfaceFleet = {
  play: async ({ canvasElement }) => {
    const items = getStatItems(canvasElement)

    expect(getStatValue(items, STAT_INDEX.speed)).toHaveTextContent(i18next.t('main:Slow'))
    expect(getStatValue(items, STAT_INDEX.lv)).toHaveTextContent('422')
    expect(getStatValue(items, STAT_INDEX.fp)).toHaveTextContent('317')
    expect(getStatValue(items, STAT_INDEX.asw)).toHaveTextContent('210')
    expect(getStatValue(items, STAT_INDEX.aa)).toHaveTextContent('387')
    expect(getStatValue(items, STAT_INDEX.fighterPower).textContent).toMatch(/^\d+( ~ \d+)?$/)
    expect(getStatValue(items, STAT_INDEX.los).textContent).toMatch(/^\d+\.\d$/)
    expect(canvasElement.querySelector('.expedition-timer')).toBeInstanceOf(HTMLElement)
    expect(items[STAT_INDEX.timer]).toHaveTextContent(i18next.t('main:Resting'))

    const fighterPower = getStatTooltipTarget(items, STAT_INDEX.fighterPower)
    await userEvent.hover(fighterPower)
    await expectTooltipToContain(i18next.t('main:Minimum FP'))
    expect(
      within(document.body).getByText(i18next.t('main:Maximum FP'), { exact: false }),
    ).toBeVisible()
    expect(
      within(document.body).getByText(i18next.t('main:Basic FP'), { exact: false }),
    ).toBeVisible()
    await userEvent.unhover(fighterPower)

    const los = getStatTooltipTarget(items, STAT_INDEX.los)
    await userEvent.hover(los)
    await expectTooltipToContain(i18next.t('main:Formula 33'))
    expect(within(document.body).getByText(i18next.t('main:Total'))).toBeVisible()
    expect(within(document.body).getByText('× 2')).toBeVisible()
  },
  render: (args) => (
    <Frame>
      <FleetStat {...args} />
    </Frame>
  ),
} satisfies Story

export const CarrierTaskForce = {
  parameters: {
    portState: carrierFleet,
  },
  play: async ({ canvasElement }) => {
    const items = getStatItems(canvasElement)
    expect(getStatValue(items, STAT_INDEX.speed)).toHaveTextContent(i18next.t('main:Slow'))

    // Aircrew proficiency gives the carrier loadout a minimum/maximum range.
    const fighterPower = getStatTooltipTarget(items, STAT_INDEX.fighterPower)
    expect(fighterPower.textContent).toMatch(/^\d+ ~ \d+$/)
    await userEvent.hover(fighterPower)
    await expectTooltipToContain(i18next.t('main:Minimum FP'))
    expect(
      within(document.body).getByText(i18next.t('main:Maximum FP'), { exact: false }),
    ).toBeVisible()
    expect(
      within(document.body).getByText(i18next.t('main:Basic FP'), { exact: false }),
    ).toBeVisible()
    await userEvent.unhover(fighterPower)

    const los = getStatTooltipTarget(items, STAT_INDEX.los)
    await userEvent.hover(los)
    await expectTooltipToContain(i18next.t('main:Formula 33'))
    expect(within(document.body).getByText('× 4')).toBeVisible()
  },
  render: (args) => (
    <Frame>
      <FleetStat {...args} />
    </Frame>
  ),
} satisfies Story

export const MiniMode = {
  args: {
    isMini: true,
  },
  play: async ({ canvasElement }) => {
    // speed, then fighter power, LOS and total level
    expect(canvasElement.querySelectorAll('.fleet-stat-value')).toHaveLength(4)

    expect(within(canvasElement).getByText(i18next.t('main:Slow'))).toBeVisible()
    expect(
      within(canvasElement).getByText(i18next.t('main:FighterPowerShort'), { exact: false }),
    ).toBeVisible()
    expect(within(canvasElement).getByText(i18next.t('main:LOS'), { exact: false })).toBeVisible()

    // The compact variant drops the full stat grid and the resting timer.
    expect(canvasElement.querySelector('.expedition-timer')).toBeNull()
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
    if (!(timer instanceof HTMLElement)) return

    const readTimer = () => timer.textContent?.trim() ?? ''
    expect(readTimer()).toMatch(/^\d{2}:\d{2}:\d{2}$/)
    const before = readTimer()

    // The production timer is live: wait for the registered ticker to render a
    // smaller remaining time rather than only checking the initial frame. Give
    // the browser three seconds so a single one-second tick cannot race the
    // default wait timeout.
    await waitFor(() => expect(readTimer()).not.toBe(before), { timeout: 3_000 })
    expect(readTimer()).toMatch(/^\d{2}:\d{2}:\d{2}$/)
  },
  render: (args) => (
    <Frame>
      <FleetStat {...args} />
    </Frame>
  ),
} satisfies Story

export const EmptyFleet = {
  args: {
    fleetId: 3,
  },
  play: async ({ canvasElement }) => {
    const items = getStatItems(canvasElement)

    expect(getStatValue(items, STAT_INDEX.speed)).toHaveTextContent(i18next.t('main:Unknown'))
    expect(getStatValue(items, STAT_INDEX.lv)).toHaveTextContent('0')
    expect(getStatValue(items, STAT_INDEX.fp)).toHaveTextContent('0')
    expect(getStatValue(items, STAT_INDEX.asw)).toHaveTextContent('0')
    expect(getStatValue(items, STAT_INDEX.aa)).toHaveTextContent('0')
    expect(getStatValue(items, STAT_INDEX.fighterPower)).toHaveTextContent('0')
    // Production formula 33 subtracts the admiral-level term and then adds the
    // empty-slot bonus, so an empty fleet renders a negative LOS (-36.0 here)
    // instead of a clean zero. Keep the existing calculation and assert that it
    // stays a finite formatted number rather than turning into NaN.
    expect(getStatValue(items, STAT_INDEX.los).textContent).toMatch(/^-?\d+\.\d$/)

    // An empty fleet has no ship conditions, so the resting time is
    // Math.max(...[]) === -Infinity. CountdownTimer treats a negative
    // completeTime as "not started" and resolveTime returns an empty string:
    // the timer element is mounted, but deliberately renders no text.
    const timer = canvasElement.querySelector('.expedition-timer')
    expect(timer).toBeInstanceOf(HTMLElement)
    if (!(timer instanceof HTMLElement)) return
    expect(timer.textContent).toBe('')
  },
  render: (args) => (
    <Frame>
      <FleetStat {...args} />
    </Frame>
  ),
} satisfies Story
