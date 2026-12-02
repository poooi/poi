import type { Meta, StoryObj } from '@storybook/react-vite'

import React from 'react'
import { expect, spyOn, waitFor, within } from 'storybook/test'
import { styled } from 'styled-components'
import { getStore } from 'views/create-store'
import i18next from 'views/env-parts/i18next'

import { createPresetPortState } from '../../../.storybook/fixtures/presets'
import { reactClass as MainView } from './index'

const Frame = styled.div`
  height: 620px;
  width: 760px;
`

// The grid reads its initial width from the layout slice; keeping it in sync
// with the frame avoids a resize dispatch before the panel assertions run.
const MAIN_PANE_LAYOUT = { mainpane: { height: 620, width: 760 } }

const defaultPortState = createPresetPortState({ layout: MAIN_PANE_LAYOUT })

const editablePortState = createPresetPortState({
  layout: MAIN_PANE_LAYOUT,
  config: { poi: { layout: { editable: true } } },
})

// The six core Main panels. The compact fleet panel is assert-mounted too, but
// it is a seventh grid item rather than one of the six core cards.
const CORE_PANEL_SELECTORS = [
  '.teitoku-panel',
  '.resource-panel',
  '.repair-panel',
  '.construction-panel',
  '.expedition-panel',
  '.task-panel',
] as const

// React's development messages for the production styled-components props that
// reach the DOM while rendering this page. Keep the full message format and the
// exact observed prop names so a new prop or a different warning fails the story.
const REACT_UNKNOWN_PROP_FORMAT =
  'Warning: React does not recognize the `%s` prop on a DOM element. If you ' +
  'intentionally want it to appear in the DOM as a custom ' +
  'attribute, spell it as lowercase `%s` instead. ' +
  'If you accidentally passed it from a parent component, remove ' +
  'it from the DOM element.'

const REACT_NON_BOOLEAN_FORMAT =
  'Warning: Received `%s` for a non-boolean attribute `%s`.\n\n' +
  'If you want to write it to the DOM, pass a string instead: ' +
  '%s="%s" or %s={value.toString()}.'

const REACT_NON_BOOLEAN_CONDITIONAL_FORMAT =
  REACT_NON_BOOLEAN_FORMAT +
  '\n\nIf you used to conditionally omit it with %s={condition && value}, ' +
  'pass %s={condition ? value : undefined} instead.'

const OBSERVED_UNKNOWN_PROPS = new Set(['alwaysShow', 'isLBAC', 'isMini', 'shipName', 'showOnslot'])

const OBSERVED_NON_BOOLEAN_PROPS = new Set([
  'active',
  'avatar',
  'bottom',
  'dec',
  'foreign',
  'inc',
  'left',
  'right',
  'top',
  'transition',
  'warning',
])

const RESELECT_IDENTITY_WARNING =
  'The result function returned its own inputs without modification.'

const formatWithoutStackSuffix = (message: string) =>
  message.endsWith('%s') ? message.slice(0, -2) : message

const isObservedProductionWarning = (args: readonly unknown[]): boolean => {
  const message = String(args[0] ?? '')
  if (message.startsWith(RESELECT_IDENTITY_WARNING)) return true

  const format = formatWithoutStackSuffix(message)
  if (format === REACT_UNKNOWN_PROP_FORMAT) {
    return OBSERVED_UNKNOWN_PROPS.has(String(args[1] ?? ''))
  }
  if (format === REACT_NON_BOOLEAN_FORMAT || format === REACT_NON_BOOLEAN_CONDITIONAL_FORMAT) {
    // React passes the value first and the attribute name second.
    return OBSERVED_NON_BOOLEAN_PROPS.has(String(args[2] ?? ''))
  }
  return false
}

const meta = {
  component: MainView,
  parameters: {
    layout: 'centered',
  },
  title: 'Main/MainView',
} satisfies Meta<typeof MainView>

export default meta

type Story = StoryObj<typeof meta>

const expectPanelsMounted = async (canvasElement: HTMLElement) => {
  await waitFor(() => {
    expect(canvasElement.querySelectorAll('.react-grid-item')).toHaveLength(7)
  })

  for (const selector of CORE_PANEL_SELECTORS) {
    const panel = canvasElement.querySelector(selector)
    expect(panel).toBeInstanceOf(HTMLElement)
    if (!(panel instanceof HTMLElement)) continue
    expect(panel.querySelector('.bp6-card')).toBeInstanceOf(HTMLElement)
  }

  const miniship = canvasElement.querySelector('.miniship')
  expect(miniship).toBeInstanceOf(HTMLElement)
  expect(miniship?.querySelector('.bp6-card')).toBeInstanceOf(HTMLElement)
}

const createMainViewStory = (
  parameters: Story['parameters'],
  play: NonNullable<Story['play']>,
): Story => {
  // Keep the captured calls local to this story's beforeEach / play pair.
  const consoleErrorCalls: unknown[][] = []

  return {
    beforeEach: () => {
      consoleErrorCalls.length = 0
      const originalError = console.error
      const spy = spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
        consoleErrorCalls.push(args)
        originalError(...args)
      })
      return () => spy.mockRestore()
    },
    parameters,
    play: async (context) => {
      await play(context)
      const unexpected = consoleErrorCalls.filter((args) => !isObservedProductionWarning(args))
      expect(unexpected).toEqual([])
    },
    render: () => (
      <Frame>
        <MainView />
      </Frame>
    ),
  }
}

export const DefaultLayout = createMainViewStory(
  {
    a11y: {
      // The composed Main view inherits the production panel accessibility
      // issues (unnamed controls, progress bars and portraits). Tracked in
      // poi#2750 and poi#2753.
      test: 'todo',
    },
    portState: defaultPortState,
  },
  async ({ canvasElement }) => {
    expect(getStore('info.basic.api_level')).toBe(120)
    await expectPanelsMounted(canvasElement)

    // Each core panel actually rendered its production content, not just an
    // empty grid slot.
    const canvas = within(canvasElement)
    const nickname = getStore('info.basic.api_nickname')
    expect(typeof nickname).toBe('string')
    expect(await canvas.findByText(String(nickname))).toBeVisible()
    expect(canvasElement.querySelectorAll('.material-container')).toHaveLength(8)
    expect(canvasElement.querySelectorAll('.ship-deck')).toHaveLength(5)
    const miniship = canvasElement.querySelector('.miniship')
    expect(miniship).toBeInstanceOf(HTMLElement)
    if (miniship instanceof HTMLElement) {
      expect(within(miniship).getByText(i18next.t('resources:秋月改'))).toBeVisible()
    }
    expect((await canvas.findAllByText(i18next.t('resources:赤城改二'))).length).toBeGreaterThan(0)
    expect(canvasElement.querySelectorAll('.kdock-item-wrapper')).toHaveLength(4)
    expect(canvasElement.querySelectorAll('.expedition-item')).toHaveLength(3)
    expect(await canvas.findByText(`05 - ${i18next.t('resources:海上護衛任務')}`)).toBeVisible()
    expect(canvasElement.querySelectorAll('.task-item').length).toBeGreaterThan(0)
  },
)

export const EditableGridMode = createMainViewStory(
  {
    a11y: {
      // Same inherited panel accessibility issues as DefaultLayout.
      test: 'todo',
    },
    portState: editablePortState,
  },
  async ({ canvasElement }) => {
    expect(getStore('config.poi.layout.editable')).toBe(true)
    await expectPanelsMounted(canvasElement)

    const cards = canvasElement.querySelectorAll('.bp6-card')
    expect(cards).toHaveLength(7)
    expect(canvasElement.querySelectorAll('.bp6-card.bp6-interactive')).toHaveLength(7)
    expect(canvasElement.querySelectorAll('.bp6-card.bp6-elevation-2')).toHaveLength(7)

    // Editable mode enables react-grid-layout resizing for every grid item.
    await waitFor(() => {
      expect(
        canvasElement.querySelectorAll('.react-resizable-handle').length,
      ).toBeGreaterThanOrEqual(7)
    })
  },
)

export const NotLoggedInLayout = createMainViewStory(
  {
    a11y: {
      // Same inherited panel accessibility issues as DefaultLayout.
      test: 'todo',
    },
    // An empty preloaded state is the app's not-logged-in shape: no port data,
    // no fleets, no ships and no master data.
    portState: {},
  },
  async ({ canvasElement }) => {
    expect(getStore('info.basic.api_level')).toBeUndefined()
    await expectPanelsMounted(canvasElement)

    const canvas = within(canvasElement)
    expect(await canvas.findByText(i18next.t('main:Admiral [Not logged in]'))).toBeVisible()

    // Populated slices from the default state stay empty, so the panels fall
    // back to their unknown-value rendering instead of showing stale data.
    const amounts = Array.from(canvasElement.querySelectorAll('.material-amount'))
    expect(amounts).toHaveLength(8)
    for (const amount of amounts) {
      expect(amount.textContent?.trim()).toBe('??')
    }

    expect(canvasElement.querySelectorAll('.ship-deck')).toHaveLength(5)
    expect(canvasElement.querySelectorAll('.ndock-item')).toHaveLength(4)
    expect(canvasElement.querySelectorAll('.kdock-item-wrapper')).toHaveLength(4)
    expect(canvasElement.querySelectorAll('.expedition-item')).toHaveLength(3)
  },
)
