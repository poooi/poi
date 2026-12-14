import type { Meta, StoryObj } from '@storybook/react-vite'

import { Icon } from '@blueprintjs/core'
import React from 'react'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import { styled } from 'styled-components'
import { getStore } from 'views/create-store'
import { config } from 'views/env'
import i18next from 'views/env-parts/i18next'

import { createMockPlugin } from '../../../.storybook/fixtures/builders'
import { createPresetPortState } from '../../../.storybook/fixtures/presets'
import { CONTROL_BAR_SETTINGS_ANCHOR } from '../info/control'
import { openSettingsPage, SETTINGS_TAB_DISPLAY } from '../settings/navigation'
import { ControlledTabArea } from './index'

const Frame = styled.div`
  height: 660px;
  width: 1200px;
`

const DashboardPane = () => <div className="story-plugin-pane">Dashboard plugin content</div>
const QuestPane = () => <div className="story-plugin-pane">Quest tracker content</div>

const dashboardPlugin = createMockPlugin({
  author: 'poi team',
  displayIcon: <Icon icon="dashboard" />,
  displayName: 'Dashboard',
  id: 'dashboard',
  name: 'Dashboard',
  packageName: 'poi-plugin-dashboard',
  reactClass: DashboardPane,
})

const questsPlugin = createMockPlugin({
  author: 'poi team',
  displayIcon: <Icon icon="clipboard" />,
  displayName: 'Quest Tracker',
  id: 'quests',
  name: 'Quest Tracker',
  packageName: 'poi-plugin-quests',
  priority: 10,
  reactClass: QuestPane,
})

const doubleTabbedPortState = createPresetPortState({
  config: {
    poi: {
      layout: { editable: false },
      tabarea: { double: true, vertical: false },
    },
  },
  layout: {
    mainpane: { height: 620, width: 540 },
    webview: { width: 540 },
  },
  plugins: [dashboardPlugin, questsPlugin],
  ui: {
    activeMainTab: 'main-view',
    activePluginName: dashboardPlugin.id,
  },
})

const meta = {
  parameters: {
    layout: 'centered',
    portState: doubleTabbedPortState,
  },
  title: 'Chrome/TabArea/ControlledTabArea',
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

const getPane = (canvasElement: HTMLElement, selector: string): HTMLElement => {
  const pane = canvasElement.querySelector(selector)
  expect(pane).toBeInstanceOf(HTMLElement)
  if (!(pane instanceof HTMLElement)) throw new Error(`tab pane "${selector}" was not rendered`)
  return pane
}

const getPositionerVisibility = (pane: HTMLElement): string => {
  const positioner = pane.parentElement
  expect(positioner).not.toBeNull()
  if (!positioner) return ''
  return getComputedStyle(positioner).contentVisibility
}

const getResizable = (canvasElement: HTMLElement): HTMLElement => {
  const resizable = canvasElement.querySelector('.resizable-component')
  expect(resizable).toBeInstanceOf(HTMLElement)
  if (!(resizable instanceof HTMLElement)) throw new Error('resizable tab area not rendered')
  return resizable
}

export const DoubleTabbedDefault = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    // Left side: the three main tabs. Right side: the active plugin.
    expect(canvas.getByRole('tab', { name: i18next.t('main:Overview') })).toBeVisible()
    expect(canvas.getByRole('tab', { name: i18next.t('main:Fleet') })).toBeVisible()
    expect(canvas.getByRole('tab', { name: i18next.t('setting:Settings') })).toBeVisible()
    const pluginButton = canvas.getByRole('button', { name: 'Dashboard' })
    expect(pluginButton).toBeVisible()
    expect(canvas.getByText('Dashboard plugin content')).toBeVisible()
    expect(getPositionerVisibility(getPane(canvasElement, '.main-view'))).toBe('visible')

    // Switching the left tab keeps the right plugin pane mounted and visible.
    await userEvent.click(canvas.getByRole('tab', { name: i18next.t('main:Fleet') }))
    await waitFor(() => expect(getStore('ui.activeMainTab')).toBe('ship-view'))
    await waitFor(() =>
      expect(getPositionerVisibility(getPane(canvasElement, '.ship-view'))).toBe('visible'),
    )
    await waitFor(() =>
      expect(getPositionerVisibility(getPane(canvasElement, '.main-view'))).toBe('hidden'),
    )
    expect(canvas.getByText('Dashboard plugin content')).toBeVisible()

    // The right drawer switches only the plugin side of the double layout.
    await userEvent.click(pluginButton)
    await waitFor(() =>
      expect(
        canvas.getByText(i18next.t('main:Right-click a plugin for more options')),
      ).toBeVisible(),
    )
    // The composed shell also mounts the hidden Settings pane, which lists the
    // same plugins. Scope the click to the right panel's open menu and use its
    // menuitem instead of matching the plugin name anywhere in the document.
    const pluginPanel = pluginButton.closest('.poi-tab-container')
    expect(pluginPanel).toBeInstanceOf(HTMLElement)
    if (!(pluginPanel instanceof HTMLElement)) throw new Error('right panel not rendered')
    const pluginMenu = within(pluginPanel).getByRole('menu')
    await userEvent.click(within(pluginMenu).getByRole('menuitem', { name: 'Quest Tracker' }))
    await waitFor(() => expect(getStore('ui.activePluginName')).toBe(questsPlugin.id))
    await waitFor(() => expect(canvas.getByText('Quest tracker content')).toBeVisible())
    expect(getStore('ui.activeMainTab')).toBe('ship-view')
    // The outgoing plugin pane keeps its slide-out animation, then stays
    // mounted but content-visibility hidden.
    await waitFor(() =>
      expect(getPositionerVisibility(getPane(canvasElement, '#dashboard'))).toBe('hidden'),
    )
    expect(getPositionerVisibility(getPane(canvasElement, '#quests'))).toBe('visible')

    await userEvent.click(canvas.getByRole('tab', { name: i18next.t('setting:Settings') }))
    await waitFor(() => expect(getStore('ui.activeMainTab')).toBe('settings'))
    expect(canvas.getByText('Quest tracker content')).toBeVisible()
  },
  render: () => (
    <Frame>
      <ControlledTabArea />
    </Frame>
  ),
} satisfies Story

export const LockedTabMode = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const resizable = getResizable(canvasElement)

    // Locked layout: the production ResizableArea has no width resize handle.
    expect(resizable.classList.contains('width-resize')).toBe(false)

    // Disabling transitions leaves no animationend event to retire the old pane.
    config.set('poi.transition.enable', false)
    await waitFor(() => expect(getStore('config.poi.transition.enable')).toBe(false))

    // Tab switching still works while the layout is locked.
    await userEvent.click(canvas.getByRole('tab', { name: i18next.t('main:Fleet') }))
    await waitFor(() => expect(getStore('ui.activeMainTab')).toBe('ship-view'))
    await waitFor(() =>
      expect(getPositionerVisibility(getPane(canvasElement, '.ship-view'))).toBe('visible'),
    )
    await waitFor(() =>
      expect(getPositionerVisibility(getPane(canvasElement, '.main-view'))).toBe('hidden'),
    )

    // Unlocking exposes the width resize handle; locking removes it again.
    config.set('poi.layout.editable', true)
    await waitFor(() =>
      expect(getResizable(canvasElement).classList.contains('width-resize')).toBe(true),
    )
    expect(getStore('config.poi.layout.editable')).toBe(true)

    config.set('poi.layout.editable', false)
    await waitFor(() =>
      expect(getResizable(canvasElement).classList.contains('width-resize')).toBe(false),
    )
    expect(canvas.getByRole('button', { name: 'Dashboard' })).toBeVisible()
  },
  render: () => (
    <Frame>
      <ControlledTabArea />
    </Frame>
  ),
} satisfies Story

/** The control bar's "Customize control bar…" opens Display settings at its group. */
export const OpenSettingsAtAnchor = {
  play: async ({ canvasElement }) => {
    openSettingsPage({ tabId: SETTINGS_TAB_DISPLAY, anchor: CONTROL_BAR_SETTINGS_ANCHOR })
    await waitFor(() => expect(getStore('ui.activeMainTab')).toBe('settings'))
    // the Display page loads on this switch; the anchor scrolls into view once laid out
    await waitFor(
      () => {
        const anchor = canvasElement.querySelector(`#${CONTROL_BAR_SETTINGS_ANCHOR}`)
        expect(anchor).toBeInstanceOf(HTMLElement)
        if (!(anchor instanceof HTMLElement)) return
        const pane = anchor.closest('.settings-view') ?? canvasElement
        const { top, bottom } = pane.getBoundingClientRect()
        const anchorTop = anchor.getBoundingClientRect().top
        expect(anchorTop).toBeGreaterThanOrEqual(top)
        expect(anchorTop).toBeLessThan(bottom)
      },
      { timeout: 4000 },
    )
  },
  render: () => (
    <Frame>
      <ControlledTabArea />
    </Frame>
  ),
} satisfies Story
