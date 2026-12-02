import type { Meta, StoryObj } from '@storybook/react-vite'
import type { FcdMapData } from 'views/redux/fcd'

import React from 'react'
import { expect, userEvent, waitFor } from 'storybook/test'
import { styled } from 'styled-components'
import { config } from 'views/env'
import i18next from 'views/env-parts/i18next'

import { createPresetPortState } from '../../../.storybook/fixtures/presets'
import { PoiMapReminder } from './map-reminder'

// The real 1-1 layout, so the route drawing has actual spots and a boss node.
const MAP_ROUTE_1_1: FcdMapData = {
  route: {
    0: [null, '1'],
    1: ['1', 'A'],
    2: ['A', 'B'],
    3: ['A', 'C'],
  },
  spots: {
    '1': [260, 246, 'start'],
    A: [597, 328, ''],
    B: [840, 204, ''],
    C: [858, 486, ''],
  },
}

// `poi-map-reminder` is a 135px flex item in the info bar.
const Frame = styled.div`
  align-items: center;
  display: flex;
  height: 90px;
  justify-content: flex-end;
  width: 220px;
`

interface EventMapOptions {
  gaugeType: number
  maxHp: number
  nowHp: number
  rank: number
}

const createEventMapPortState = ({ gaugeType, maxHp, nowHp, rank }: EventMapOptions) =>
  createPresetPortState({
    fcd: {
      map: {
        '1-1': MAP_ROUTE_1_1,
      },
    },
    info: {
      maps: {
        11: {
          api_eventmap: {
            api_gauge_type: gaugeType,
            api_max_maphp: maxHp,
            api_now_maphp: nowHp,
            api_selected_rank: rank,
          },
          api_id: 11,
        },
      },
    },
    sortie: {
      bossSpot: 3,
      currentNode: 2,
      itemHistory: [{ 1: 30, 2: 20 }],
      nextEnemyInfo: [{ api_kind: 1, api_ship_ids: [1501, 1502] }],
      sortieMapId: 11,
      spotHistory: [0, 1, 2],
    },
  })

const bossGaugePortState = createEventMapPortState({
  gaugeType: 3,
  maxHp: 500,
  nowHp: 320,
  rank: 4,
})

const transportGaugePortState = createEventMapPortState({
  gaugeType: 2,
  maxHp: 600,
  nowHp: 180,
  rank: 3,
})

const finalKillPortState = createEventMapPortState({
  gaugeType: 3,
  maxHp: 500,
  nowHp: 1,
  rank: 4,
})

const meta = {
  parameters: {
    a11y: {
      // The production popover renders enemy portraits without alt text, an
      // unnamed HP ProgressBar, and an icon-only pin button (axe image-alt,
      // aria-progressbar-name, button-name). Legacy markup, left as-is.
      test: 'todo',
    },
    layout: 'centered',
    portState: bossGaugePortState,
  },
  title: 'Chrome/MapReminder',
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

const getReminder = (canvasElement: HTMLElement): HTMLElement => {
  const reminder = canvasElement.querySelector('poi-map-reminder')
  expect(reminder).toBeInstanceOf(HTMLElement)
  if (!(reminder instanceof HTMLElement)) throw new Error('map reminder not rendered')
  return reminder
}

const getTrigger = (canvasElement: HTMLElement): HTMLElement => {
  const trigger = canvasElement.querySelector('#map-reminder-area')
  expect(trigger).toBeInstanceOf(HTMLElement)
  if (!(trigger instanceof HTMLElement)) throw new Error('map reminder trigger not rendered')
  return trigger
}

const openPopover = async (canvasElement: HTMLElement): Promise<HTMLElement> => {
  await userEvent.hover(getTrigger(canvasElement))
  await waitFor(() => {
    expect(
      document.body.querySelector('.map-reminder-popover .bp6-popover-content'),
    ).toBeInstanceOf(HTMLElement)
  })
  const popover = document.body.querySelector('.map-reminder-popover')
  expect(popover).toBeInstanceOf(HTMLElement)
  if (!(popover instanceof HTMLElement)) throw new Error('map reminder popover not rendered')
  return popover
}

const getProgress = (reminder: HTMLElement): HTMLElement => {
  const progress = reminder.querySelector('.map-hp-progress')
  expect(progress).toBeInstanceOf(HTMLElement)
  if (!(progress instanceof HTMLElement)) throw new Error('map HP progress not rendered')
  return progress
}

export const InSortieBossGauge = {
  play: async ({ canvasElement }) => {
    const reminder = getReminder(canvasElement)

    // The event map rank is appended to the area number.
    expect(reminder.textContent).toContain(`1-1${i18next.t('others:甲')}`)

    const popover = await openPopover(canvasElement)
    expect(popover.textContent).toContain(`${i18next.t('others:Node')}: B (2)`)
    expect(popover.textContent).toContain('HP: 320 / 500')
    expect(getProgress(reminder).getAttribute('aria-valuenow')).toBe('64')
    expect(popover.textContent).toContain(i18next.t('others:Resources'))
    expect(popover.querySelectorAll('.item-stat')).toHaveLength(2)
    expect(popover.textContent).toContain('+30')
    expect(popover.textContent).toContain('+20')

    // The travelled route and the enemy fleet ahead are both drawn.
    expect(popover.querySelectorAll('.maproutes line').length).toBeGreaterThanOrEqual(4)
    expect(popover.querySelectorAll('.maproutes rect').length).toBeGreaterThan(4)
    expect(popover.querySelectorAll('.ship-avatar').length).toBe(2)

    // Pinning keeps the popover open and stores the preference through config.
    const pin = popover.querySelector('.bp6-button')
    expect(pin).toBeInstanceOf(HTMLElement)
    if (!(pin instanceof HTMLElement)) return
    await userEvent.click(pin)
    await waitFor(() => expect(config.get('poi.misc.pinminimap')).toBe(true))
    await waitFor(() => {
      expect(document.body.querySelector('.map-reminder-popover')?.className).toContain('pinned')
    })
  },
  render: () => (
    <Frame>
      <PoiMapReminder />
    </Frame>
  ),
} satisfies Story

export const TransportGauge = {
  parameters: {
    portState: transportGaugePortState,
  },
  play: async ({ canvasElement }) => {
    const reminder = getReminder(canvasElement)
    expect(reminder.textContent).toContain(`1-1${i18next.t('others:乙')}`)

    const popover = await openPopover(canvasElement)
    expect(popover.textContent).toContain(`${i18next.t('others:Node')}: B (2)`)
    // The reminder shows every event gauge through the same HP bar; the gauge
    // type only changes the underlying event data, not the product labels.
    expect(popover.textContent).toContain('HP: 180 / 600')
    expect(getProgress(reminder).getAttribute('aria-valuenow')).toBe('30')
  },
  render: () => (
    <Frame>
      <PoiMapReminder />
    </Frame>
  ),
} satisfies Story

export const FinalKillState = {
  parameters: {
    portState: finalKillPortState,
  },
  play: async ({ canvasElement }) => {
    const reminder = getReminder(canvasElement)
    expect(reminder.textContent).toContain(`1-1${i18next.t('others:甲')}`)

    const popover = await openPopover(canvasElement)
    // Product gap: PoiMapReminder has no final-kill-specific rendering. The
    // only verified behaviour is the real one-unit gauge (1 / 500, rounded to
    // 0% by Blueprint) still rendering inside the popover.
    expect(popover.textContent).toContain('HP: 1 / 500')
    expect(getProgress(reminder).getAttribute('aria-valuenow')).toBe('0')
    expect(popover.querySelectorAll('.maproutes line').length).toBeGreaterThanOrEqual(4)
  },
  render: () => (
    <Frame>
      <PoiMapReminder />
    </Frame>
  ),
} satisfies Story

export const IdleNotInSortie = {
  parameters: {
    portState: createPresetPortState(),
  },
  play: async ({ canvasElement }) => {
    const reminder = getReminder(canvasElement)
    expect(reminder.textContent).toContain(i18next.t('others:Not in sortie'))
    expect(reminder.querySelector('.map-hp-progress')).toBeNull()

    // The popover is disabled outside a sortie, so hovering shows nothing.
    await userEvent.hover(getTrigger(canvasElement))
    expect(document.body.querySelector('.map-reminder-popover .bp6-popover-content')).toBeNull()
    expect(document.body.querySelector('.map-info-msg')).toBeNull()
  },
  render: () => (
    <Frame>
      <PoiMapReminder />
    </Frame>
  ),
} satisfies Story
