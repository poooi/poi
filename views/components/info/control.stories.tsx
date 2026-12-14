import type { Meta, StoryObj } from '@storybook/react-vite'

import React from 'react'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import { styled } from 'styled-components'
import { getStore } from 'views/create-store'
import i18next from 'views/env-parts/i18next'

import { createPresetPortState } from '../../../.storybook/fixtures/presets'
import { emitRendererEvent, ipcRenderer } from '../../../.storybook/shims/electron'
import { PoiControl } from './control'
import { CHEVRON, CONTROL_ACTION_IDS } from './control-layout'
import { resetControlLayout, saveControlLayout } from './use-control-layout'

// `poi-control` is a flex item in the info bar, 30px per visible button (chevron included).
const Frame = styled.div`
  align-items: center;
  display: flex;
  height: 60px;
  width: 320px;
`

const mutedPortState = createPresetPortState({
  config: { poi: { content: { muted: true } } },
})

const editablePortState = createPresetPortState({
  config: { poi: { layout: { editable: true } } },
})

const setStoryPlatform = (platform: 'darwin' | 'win32') => {
  const processShim = Reflect.get(globalThis, 'process')
  if (processShim && typeof processShim === 'object') {
    Reflect.set(processShim, 'platform', platform)
  }
}

/**
 * Install the story platform before the child renders, so PoiControl's mount
 * effects read the chosen platform. The value is restored as soon as the story
 * unmounts.
 */
const PlatformHarness = ({
  children,
  platform,
}: {
  children: React.ReactNode
  platform: 'darwin' | 'win32'
}) => {
  setStoryPlatform(platform)

  React.useEffect(
    () => () => {
      // Drop the story's Touch Bar listener even when play failed before its
      // explicit cleanup, then restore the default platform.
      ipcRenderer.removeAllListeners('touchbar')
      setStoryPlatform('win32')
    },
    [],
  )

  return <>{children}</>
}

const meta = {
  component: PoiControl,
  parameters: {
    layout: 'centered',
    portState: createPresetPortState(),
  },
  title: 'Chrome/Control',
} satisfies Meta<typeof PoiControl>

export default meta

type Story = StoryObj<typeof meta>

const getButton = (canvasElement: HTMLElement, name: string): HTMLElement => {
  const button = canvasElement.querySelector(`[aria-label="${name}"]`)
  expect(button).toBeInstanceOf(HTMLElement)
  if (!(button instanceof HTMLElement)) throw new Error(`control button "${name}" not rendered`)
  return button
}

const expectIcon = (button: HTMLElement, icon: string) => {
  expect(button.querySelector(`[data-icon="${icon}"]`)).not.toBeNull()
}

const renderControl = () => (
  <Frame>
    <PoiControl />
  </Frame>
)

export const DefaultToolbar = {
  play: async ({ canvasElement }) => {
    // Every production control is present with its translated tooltip name.
    for (const name of [
      i18next.t('others:Developer Tools'),
      i18next.t('others:Take a screenshot'),
      i18next.t('others:Volume off'),
      i18next.t('others:Open cache dir'),
      i18next.t('others:Open screenshot dir'),
      i18next.t('others:Auto adjust'),
      i18next.t('others:Unlock panel'),
      i18next.t('others:Refresh game'),
    ]) {
      expect(getButton(canvasElement, name)).toBeInstanceOf(HTMLElement)
    }

    // The chevron expands the toolbar.
    const buttons = canvasElement.querySelectorAll('poi-control button')
    const chevron = buttons[buttons.length - 1]
    expect(chevron).toBeInstanceOf(HTMLElement)
    if (!(chevron instanceof HTMLElement)) return
    await userEvent.click(chevron)
    expectIcon(chevron, 'chevron-left')
    await userEvent.click(chevron)
    expectIcon(chevron, 'chevron-right')

    // Right-clicking the chevron offers the layout shortcuts. The menu's Popover is mounted
    // only while open: a closed one beside the bar from startup tripped the ResizeObserver
    // loop error that the packaged-app smoke tests treat as fatal.
    const virtualTarget = () => document.body.querySelector('.bp6-context-menu-virtual-target')
    expect(virtualTarget()).toBeNull()
    await userEvent.pointer({ keys: '[MouseRight]', target: chevron })
    await waitFor(() =>
      expect(
        within(document.body).getByText(i18next.t('others:Customize control bar')),
      ).toBeInstanceOf(HTMLElement),
    )
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(virtualTarget()).toBeNull())
  },
  render: renderControl,
} satisfies Story

export const MutedAndLocked = {
  parameters: {
    portState: mutedPortState,
  },
  play: async ({ canvasElement }) => {
    // Volume starts muted, so the button offers to unmute.
    const unmuteButton = getButton(canvasElement, i18next.t('others:Volume on'))
    expectIcon(unmuteButton, 'volume-off')

    await userEvent.click(unmuteButton)
    await waitFor(() => expect(getStore('config.poi.content.muted')).toBe(false))
    expectIcon(getButton(canvasElement, i18next.t('others:Volume off')), 'volume-up')

    // A locked layout offers to unlock, then can be locked again.
    const unlockButton = getButton(canvasElement, i18next.t('others:Unlock panel'))
    expectIcon(unlockButton, 'lock')
    await userEvent.click(unlockButton)
    await waitFor(() => expect(getStore('config.poi.layout.editable')).toBe(true))

    const lockButton = getButton(canvasElement, i18next.t('others:Lock panel'))
    expectIcon(lockButton, 'unlock')
    await userEvent.click(lockButton)
    await waitFor(() => expect(getStore('config.poi.layout.editable')).toBe(false))
    expectIcon(getButton(canvasElement, i18next.t('others:Unlock panel')), 'lock')
  },
  render: renderControl,
} satisfies Story

export const EditableModeActive = {
  parameters: {
    portState: editablePortState,
  },
  play: async ({ canvasElement }) => {
    const lockButton = getButton(canvasElement, i18next.t('others:Lock panel'))
    expectIcon(lockButton, 'unlock')

    await userEvent.click(lockButton)
    await waitFor(() => expect(getStore('config.poi.layout.editable')).toBe(false))
    expectIcon(getButton(canvasElement, i18next.t('others:Unlock panel')), 'lock')
  },
  render: renderControl,
} satisfies Story

export const MacOSPlatform = {
  play: async ({ canvasElement }) => {
    // PoiControl mounted only after PlatformHarness installed darwin. The Touch
    // Bar events below are the behavioural proof that the macOS branch ran: a
    // non-darwin mount never registers these handlers. The real listener takes
    // `(event, message)`, so keep the leading event slot.
    emitRendererEvent('touchbar', undefined, 'volume')
    await waitFor(() => expect(getStore('config.poi.content.muted')).toBe(true))
    expectIcon(getButton(canvasElement, i18next.t('others:Volume on')), 'volume-off')

    emitRendererEvent('touchbar', undefined, 'edit')
    await waitFor(() => expect(getStore('config.poi.layout.editable')).toBe(true))
    expectIcon(getButton(canvasElement, i18next.t('others:Lock panel')), 'unlock')

    // Lock again to clear the one-minute auto-lock timer scheduled by unlock.
    await userEvent.click(getButton(canvasElement, i18next.t('others:Lock panel')))
    await waitFor(() => expect(getStore('config.poi.layout.editable')).toBe(false))

    // Detach the Touch Bar listener and restore the default platform as soon
    // as the macOS assertions finish, so a lazily loaded next story cannot
    // observe either the override or a stale listener.
    ipcRenderer.removeAllListeners('touchbar')
    setStoryPlatform('win32')
  },
  render: () => (
    <PlatformHarness platform="darwin">
      <Frame>
        <PoiControl />
      </Frame>
    </PlatformHarness>
  ),
} satisfies Story

/**
 * A separate hover-only scenario is useful because the alternate action is
 * otherwise hidden behind right click in production.
 */
export const AlternateActions = {
  play: async ({ canvasElement }) => {
    const devTools = getButton(canvasElement, i18next.t('others:Developer Tools'))
    await userEvent.hover(devTools)

    // Hovering reveals the alternate action as a real button, labelled from the
    // control's translations, rather than hiding it behind right click.
    await waitFor(() => {
      expect(document.body.querySelector('.poi-control-alt-portal')).toBeInstanceOf(HTMLElement)
    })
    const alternate = document.body.querySelector(
      `[aria-label="${i18next.t('others:Game view developer tools')}"]`,
    )
    expect(alternate).toBeInstanceOf(HTMLElement)
    if (!(alternate instanceof HTMLElement)) return
    await userEvent.click(alternate)
    expect(alternate).toBeInstanceOf(HTMLElement)
  },
  render: renderControl,
} satisfies Story

const customLayoutPortState = createPresetPortState({
  config: {
    poi: {
      control: {
        order: [
          'refresh',
          'screenshot',
          'devtools',
          'cacheDir',
          'screenshotDir',
          'adjust',
          'lock',
          'chevron',
        ],
        hidden: ['volume'],
        alternate: { screenshot: 'separate', devtools: 'contextmenu' },
      },
    },
  },
})

/** A user layout: reordered, one alternate separated, one action hidden, no drawer. */
export const CustomLayout = {
  parameters: {
    portState: customLayoutPortState,
  },
  play: async ({ canvasElement }) => {
    const labels = Array.from(canvasElement.querySelectorAll('poi-control button')).map((button) =>
      button.getAttribute('aria-label'),
    )
    // pinned in layout order, the clipboard copy right after its screenshot button, and no
    // chevron since nothing is left for the drawer
    expect(labels).toEqual([
      i18next.t('others:Refresh game'),
      i18next.t('others:Take a screenshot'),
      i18next.t('others:Copy screenshot to clipboard'),
      i18next.t('others:Developer Tools'),
      i18next.t('others:Open cache dir'),
      i18next.t('others:Open screenshot dir'),
      i18next.t('others:Auto adjust'),
      i18next.t('others:Unlock panel'),
    ])
    expect(
      canvasElement.querySelector(`[aria-label="${i18next.t('others:Volume off')}"]`),
    ).toBeNull()
    // the separated alternate carries the badge that marks an alternate action
    expect(
      getButton(canvasElement, i18next.t('others:Copy screenshot to clipboard')).querySelector(
        '.context-icon-badge',
      ),
    ).not.toBeNull()

    // right click only: hovering dev tools pops nothing up
    await userEvent.hover(getButton(canvasElement, i18next.t('others:Developer Tools')))
    await new Promise((resolve) => setTimeout(resolve, 300))
    expect(document.body.querySelector('.poi-control-alt-portal .bp6-popover')).toBeNull()
  },
  render: renderControl,
} satisfies Story

/** An open drawer that empties closes, so it comes back collapsed. */
export const EmptiedDrawerCollapses = {
  play: async ({ canvasElement }) => {
    const chevronOf = () => {
      const buttons = canvasElement.querySelectorAll('poi-control button')
      const last = buttons[buttons.length - 1]
      if (!(last instanceof HTMLElement)) throw new Error('control bar has no buttons')
      return last
    }
    await userEvent.click(chevronOf())
    expectIcon(chevronOf(), 'chevron-left')

    // everything pinned: no drawer, so no chevron
    saveControlLayout({ order: [...CONTROL_ACTION_IDS, CHEVRON], hidden: [], alternate: {} })
    await waitFor(() =>
      expect(canvasElement.querySelector('poi-control [data-icon^="chevron"]')).toBeNull(),
    )

    resetControlLayout()
    await waitFor(() => expectIcon(chevronOf(), 'chevron-right'))
  },
  render: renderControl,
} satisfies Story
