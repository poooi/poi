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

const eventMapPortState = createPresetPortState({
  fcd: {
    map: {
      '1-1': MAP_ROUTE_1_1,
    },
  },
  info: {
    maps: {
      11: {
        api_eventmap: {
          api_gauge_type: 3,
          api_max_maphp: 500,
          api_now_maphp: 320,
          api_selected_rank: 4,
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

const meta = {
  parameters: {
    layout: 'centered',
    portState: eventMapPortState,
  },
  title: 'Chrome/MapReminder',
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

export const SortieInProgress = {
  parameters: {
    a11y: {
      // The production popover renders enemy portraits without alt text, an
      // unnamed HP ProgressBar, and an icon-only pin button (axe image-alt,
      // aria-progressbar-name, button-name). Legacy markup, left as-is.
      test: 'todo',
    },
  },
  play: async ({ canvasElement }) => {
    const reminder = canvasElement.querySelector('poi-map-reminder')
    expect(reminder).toBeInstanceOf(HTMLElement)
    if (!(reminder instanceof HTMLElement)) return
    const trigger = canvasElement.querySelector('#map-reminder-area')
    expect(trigger).toBeInstanceOf(HTMLElement)
    if (!(trigger instanceof HTMLElement)) return

    // The event map rank is appended to the area number.
    expect(reminder.textContent).toContain(`1-1${i18next.t('others:甲')}`)

    await userEvent.hover(trigger)
    await waitFor(() => {
      expect(
        document.body.querySelector('.map-reminder-popover .bp6-popover-content'),
      ).toBeInstanceOf(HTMLElement)
    })

    const popover = document.body.querySelector('.map-reminder-popover')
    if (!(popover instanceof HTMLElement)) return
    expect(popover.textContent).toContain(`${i18next.t('others:Node')}: B (2)`)
    expect(popover.textContent).toContain('HP: 320 / 500')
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

export const NotInSortie = {
  parameters: {
    portState: createPresetPortState(),
  },
  play: async ({ canvasElement }) => {
    const reminder = canvasElement.querySelector('poi-map-reminder')
    expect(reminder).toBeInstanceOf(HTMLElement)
    if (!(reminder instanceof HTMLElement)) return
    expect(reminder.textContent).toContain(i18next.t('others:Not in sortie'))
    expect(reminder.querySelector('.map-hp-progress')).toBeNull()

    // The popover is disabled outside a sortie, so hovering shows nothing.
    const trigger = canvasElement.querySelector('#map-reminder-area')
    if (trigger instanceof HTMLElement) await userEvent.hover(trigger)
    expect(document.body.querySelector('.map-reminder-popover .bp6-popover-content')).toBeNull()
    expect(document.body.querySelector('.map-info-msg')).toBeNull()
  },
  render: () => (
    <Frame>
      <PoiMapReminder />
    </Frame>
  ),
} satisfies Story
