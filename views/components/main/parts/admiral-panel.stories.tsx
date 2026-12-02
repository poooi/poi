import type { Meta, StoryObj } from '@storybook/react-vite'

import React from 'react'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import { styled } from 'styled-components'
import { searchEventEmitter } from 'views/components/etc/global-search/event'
import { getStore } from 'views/create-store'
import i18next from 'views/env-parts/i18next'

import { createPresetPortState } from '../../../../.storybook/fixtures/presets'
import { AdmiralPanel } from './admiral-panel'

const Frame = styled.div`
  height: 180px;
  width: 760px;
`

// The panel's own exp table: the experience needed to reach level 96.
const TOTAL_EXP_LEVEL_95 = 701500

const openExpTooltip = async (canvasElement: HTMLElement) => {
  const nickname = canvasElement.querySelector('.nickname')
  expect(nickname).toBeInstanceOf(HTMLElement)
  if (!(nickname instanceof HTMLElement)) return
  await userEvent.hover(nickname)
  await waitFor(() => {
    expect(within(document.body).getByText(i18next.t('main:Total Exp'))).toBeVisible()
  })
}

const openCountdownTooltip = async (canvasElement: HTMLElement) => {
  const tag = canvasElement.querySelector('.teitoku-timer .bp6-tag')
  expect(tag).toBeInstanceOf(HTMLElement)
  if (!(tag instanceof HTMLElement)) return
  await userEvent.hover(tag)
  await waitFor(() => {
    expect(within(document.body).getByText(i18next.t('main:Next Practice'))).toBeVisible()
  })
}

const expectResetTimers = () => {
  const tooltip = within(document.body)
  for (const name of ['Practice', 'Quest', 'QuarterlyQuest', 'Senka', 'EO']) {
    expect(tooltip.getByText(i18next.t(`main:Next ${name}`))).toBeVisible()
  }
  // All five reset rows are mounted with their own countdown label.
  const countdowns = document.body.querySelectorAll('.countdown-item .countdown-timer-label')
  expect(countdowns).toHaveLength(5)
}

const clickGlobalSearch = async (canvasElement: HTMLElement) => {
  const events: Array<{ mode?: string }> = []
  const listener = (event: { mode?: string }) => events.push(event)
  searchEventEmitter.on(listener)
  try {
    await userEvent.click(within(canvasElement).getByRole('button'))
    await waitFor(() => expect(events).toHaveLength(1))
    expect(events[0].mode).toBeUndefined()
  } finally {
    searchEventEmitter.off(listener)
  }
}

// A true logged-out state: the preloaded slices stay empty instead of keeping
// the preset's roster, so the panel shows its unknown-value placeholders.
const notLoggedInPortState: Parameters<typeof createPresetPortState>[0] = { info: { basic: {} } }

const meta = {
  component: AdmiralPanel,
  parameters: {
    layout: 'centered',
  },
  title: 'Main/AdmiralPanel',
} satisfies Meta<typeof AdmiralPanel>

export default meta

type Story = StoryObj<typeof meta>

export const LoggedInNormal = {
  parameters: {
    a11y: {
      // Production SearchControl renders an icon-only button without an accessible name.
      // Tracked in poi#2750.
      test: 'todo',
    },
    portState: createPresetPortState(),
  },
  play: async ({ canvasElement }) => {
    expect(getStore('info.basic.api_level')).toBe(120)
    expect(getStore('info.basic.api_experience')).toBe(14500000)

    await openExpTooltip(canvasElement)
    const tooltip = within(document.body)
    // At the level cap there is no next-level requirement, only total exp.
    expect(tooltip.getByText(i18next.t('main:Total Exp'))).toBeVisible()
    expect(tooltip.getByText('14500000')).toBeVisible()
    expect(tooltip.queryByText(i18next.t('main:Next'), { exact: true })).toBeNull()

    expect(within(canvasElement).getByText(i18next.t('resources:元帥'))).toBeVisible()

    await openCountdownTooltip(canvasElement)
    expectResetTimers()
    await clickGlobalSearch(canvasElement)
  },
  render: () => (
    <Frame>
      <AdmiralPanel />
    </Frame>
  ),
} satisfies Story

export const MidLevelWithNextExp = {
  parameters: {
    a11y: {
      // Production SearchControl renders an icon-only button without an accessible name.
      // Tracked in poi#2750.
      test: 'todo',
    },
    portState: createPresetPortState({
      info: { basic: { api_experience: 650000, api_level: 95 } },
    }),
  },
  play: async ({ canvasElement }) => {
    expect(getStore('info.basic.api_level')).toBe(95)

    await openExpTooltip(canvasElement)
    const tooltip = within(document.body)
    expect(tooltip.getByText(i18next.t('main:Next'))).toBeVisible()
    expect(tooltip.getByText(String(TOTAL_EXP_LEVEL_95 - 650000))).toBeVisible()
    expect(tooltip.getByText(i18next.t('main:Total Exp'))).toBeVisible()
    expect(tooltip.getByText('650000')).toBeVisible()

    await openCountdownTooltip(canvasElement)
    expectResetTimers()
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
          api_max_slotitem: 25,
        },
      },
    }),
  },
  play: async ({ canvasElement }) => {
    expect(getStore('info.basic.api_max_chara')).toBe(8)
    expect(getStore('info.basic.api_max_slotitem')).toBe(25)

    const tags = Array.from(canvasElement.querySelectorAll<HTMLElement>('.bp6-tag'))
    const shipTag = tags.find((tag) => /^\d+ \/ 8$/.test(tag.textContent?.trim() ?? ''))
    const equipTag = tags.find((tag) => /^\d+ \/ 25$/.test(tag.textContent?.trim() ?? ''))

    expect(shipTag).toBeInstanceOf(HTMLElement)
    expect(equipTag).toBeInstanceOf(HTMLElement)
    expect(shipTag).toHaveClass('bp6-intent-warning')
    expect(equipTag).toHaveClass('bp6-intent-warning')
    expect(shipTag?.textContent?.trim()).toBe('6 / 8')
    expect(equipTag?.textContent?.trim()).toBe('20 / 25')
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
    portState: notLoggedInPortState,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    expect(getStore('info.basic.api_level')).toBeUndefined()
    expect(canvas.getByText(i18next.t('main:Admiral [Not logged in]'))).toBeVisible()
    // No roster and no capacity limits: both counters fall back to '?'.
    expect(canvas.getAllByText('? / ?')).toHaveLength(2)
  },
  render: () => (
    <Frame>
      <AdmiralPanel />
    </Frame>
  ),
} satisfies Story

export const EditableMode = {
  args: {
    editable: true,
  },
  parameters: {
    a11y: {
      // Production SearchControl renders an icon-only button without an accessible name.
      // Tracked in poi#2750.
      test: 'todo',
    },
    portState: createPresetPortState(),
  },
  play: async ({ canvasElement }) => {
    const card = canvasElement.querySelector('.bp6-card')
    expect(card).toBeInstanceOf(HTMLElement)
    expect(card).toHaveClass('bp6-interactive')
    expect(card).toHaveClass('bp6-elevation-2')

    expect(getStore('info.basic.api_level')).toBe(120)
    expect(
      within(canvasElement).getByText(`${i18next.t('main:Ships')}:`, { exact: false }),
    ).toBeVisible()
  },
  render: (args) => (
    <Frame>
      <AdmiralPanel {...args} />
    </Frame>
  ),
} satisfies Story
