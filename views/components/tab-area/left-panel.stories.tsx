import type { Tabs } from '@blueprintjs/core'
import type { Meta, StoryObj } from '@storybook/react-vite'
import type { RootState } from 'views/redux/reducer-factory'

import React, { useRef, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import { styled } from 'styled-components'
import { getStore } from 'views/create-store'
import i18next from 'views/env-parts/i18next'
import { createTabSwitchAction } from 'views/redux/actions/ui'

import type { PluginWindowWrapHandle } from './plugin-window-wrapper'
import type { TabContentsUnionHandle } from './tab-contents-union'

import { createMockPlugin } from '../../../.storybook/fixtures/builders'
import { createPresetPortState } from '../../../.storybook/fixtures/presets'
import { LeftPanel } from './left-panel'

const Frame = styled.div`
  height: 640px;
  width: 900px;
`

interface HarnessProps {
  doubleTabbed?: boolean
}

const DashboardPane = () => <div className="story-plugin-pane">Dashboard plugin content</div>

const QuestPane = () => <div className="story-plugin-pane">Quest tracker content</div>

const dashboardPlugin = createMockPlugin({
  author: 'poi team',
  displayName: 'Dashboard',
  id: 'dashboard',
  name: 'Dashboard',
  packageName: 'poi-plugin-dashboard',
  reactClass: DashboardPane,
})

const questsPlugin = createMockPlugin({
  author: 'poi team',
  displayName: 'Quest Tracker',
  id: 'quests',
  name: 'Quest Tracker',
  packageName: 'poi-plugin-quests',
  priority: 10,
  reactClass: QuestPane,
})

const windowPlugin = createMockPlugin({
  author: 'poi team',
  displayName: 'Map Overlay',
  id: 'window-map',
  name: 'Map Overlay',
  packageName: 'poi-plugin-window-map',
  priority: 20,
  reactClass: DashboardPane,
})

const tabbedPlugins = [dashboardPlugin, questsPlugin]
const listedPlugins = [dashboardPlugin, questsPlugin, windowPlugin]

const LeftPanelHarness = ({ doubleTabbed = false }: HarnessProps) => {
  const dispatch = useDispatch()
  const activeMainTab = useSelector(
    (state: RootState): string => state.ui?.activeMainTab ?? 'main-view',
  )
  const activePluginName = useSelector(
    (state: RootState): string => state.ui?.activePluginName ?? dashboardPlugin.id,
  )
  const [lastAction, setLastAction] = useState('none')

  const tabsRef = useRef<Tabs | null>(null)
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const tabKeyUnionRef = useRef<TabContentsUnionHandle | null>(null)
  const mainTabKeyUnionRef = useRef<TabContentsUnionHandle | null>(null)
  const windowRefs = useRef<Record<string, PluginWindowWrapHandle | null>>({})

  const isWindowMode = (plugin: { id: string }) => plugin.id === windowPlugin.id

  const onSelectTab = (key: string) => {
    if (!key) return
    const isPlugin = !['main-view', 'ship-view', 'settings'].includes(key)
    dispatch(
      createTabSwitchAction({
        tabInfo: isPlugin ? { activeMainTab: key, activePluginName: key } : { activeMainTab: key },
      }),
    )
  }

  const activePlugin =
    tabbedPlugins.find((plugin) => plugin.id === activePluginName) ?? tabbedPlugins[0]

  return (
    <Frame data-testid="frame">
      <LeftPanel
        doubleTabbed={doubleTabbed}
        activeMainTab={activeMainTab}
        activePluginName={activePluginName}
        activePlugin={activePlugin}
        tabbedPlugins={tabbedPlugins}
        listedPlugins={listedPlugins}
        isWindowMode={isWindowMode}
        onSelectTab={onSelectTab}
        onOpenWindow={(plugin) => setLastAction(`window:${plugin.id}`)}
        handlePluginPin={(plugin) => setLastAction(`pin:${plugin.id}`)}
        windowModePlugins={[]}
        pinConfig={{}}
        windowRefs={windowRefs}
        onCloseWindow={() => undefined}
        getPinButton={() => <span />}
        tabsRef={tabsRef}
        tabKeyUnionRef={tabKeyUnionRef}
        mainTabKeyUnionRef={mainTabKeyUnionRef}
        triggerRef={triggerRef}
      />
      <output data-testid="last-action">{lastAction}</output>
    </Frame>
  )
}

const meta = {
  parameters: {
    layout: 'centered',
    portState: createPresetPortState({
      config: {
        poi: {
          plugin: {
            windowmode: { 'window-map': true },
          },
        },
      },
      ui: {
        activeMainTab: 'main-view',
        activePluginName: dashboardPlugin.id,
      },
    }),
  },
  title: 'Chrome/TabArea/LeftPanel',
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

export const SingleTabbedMode = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    expect(getPositionerVisibility(getPane(canvasElement, '.main-view'))).toBe('visible')

    await userEvent.click(canvas.getByRole('tab', { name: i18next.t('main:Fleet') }))
    await waitFor(() => expect(getStore('ui.activeMainTab')).toBe('ship-view'))
    await waitFor(() =>
      expect(getPositionerVisibility(getPane(canvasElement, '.ship-view'))).toBe('visible'),
    )
    await waitFor(() =>
      expect(getPositionerVisibility(getPane(canvasElement, '.main-view'))).toBe('hidden'),
    )

    // The plugin tab keeps the active plugin's name and pane mounted.
    await userEvent.click(canvas.getByRole('tab', { name: 'Dashboard' }))
    await waitFor(() => expect(getStore('ui.activeMainTab')).toBe('dashboard'))
    await waitFor(() => expect(canvas.getByText('Dashboard plugin content')).toBeVisible())
    await waitFor(() =>
      expect(getPositionerVisibility(getPane(canvasElement, '#dashboard'))).toBe('visible'),
    )

    // Picking another plugin from the drawer switches the tab and closes it.
    const drawerTrigger = canvasElement.querySelector('.top-nav button')
    expect(drawerTrigger).toBeInstanceOf(HTMLElement)
    if (!(drawerTrigger instanceof HTMLElement)) throw new Error('drawer trigger not rendered')
    await userEvent.click(drawerTrigger)
    await waitFor(() =>
      expect(
        canvas.getByText(i18next.t('main:Right-click a plugin for more options')),
      ).toBeVisible(),
    )

    await userEvent.click(canvas.getByText('Quest Tracker'))
    await waitFor(() => expect(getStore('ui.activeMainTab')).toBe('quests'))
    await waitFor(() => expect(canvas.getByText('Quest tracker content')).toBeVisible())
    await waitFor(() =>
      expect(
        canvas.queryByText(i18next.t('main:Right-click a plugin for more options')),
      ).toBeNull(),
    )

    // Window-mode plugins are handed to the parent instead of becoming a tab.
    await userEvent.click(drawerTrigger)
    await waitFor(() => expect(canvas.getByText('Map Overlay')).toBeVisible())
    await userEvent.click(canvas.getByText('Map Overlay'))
    await waitFor(() =>
      expect(canvas.getByTestId('last-action').textContent).toBe('window:window-map'),
    )
    expect(getStore('ui.activeMainTab')).toBe('quests')

    const tabs = canvasElement.querySelectorAll('.top-nav [role="tab"]')
    const settingsTab = tabs[tabs.length - 1]
    expect(settingsTab).toBeInstanceOf(HTMLElement)
    if (!(settingsTab instanceof HTMLElement)) throw new Error('settings tab not rendered')
    await userEvent.click(settingsTab)
    await waitFor(() => expect(getStore('ui.activeMainTab')).toBe('settings'))
  },
  render: () => <LeftPanelHarness />,
} satisfies Story

const getTabList = (canvasElement: HTMLElement): HTMLElement => {
  const list = canvasElement.querySelector('.top-nav .bp6-tab-list')
  expect(list).toBeInstanceOf(HTMLElement)
  if (!(list instanceof HTMLElement)) throw new Error('nav tab list not rendered')
  return list
}

/**
 * The nav strip steps down from full labels to tighter spacing to icons as the panel
 * narrows, and at every level each tab stays inside the strip.
 */
export const DensityFitsPanelWidth = {
  play: async ({ canvasElement }) => {
    const frame = within(canvasElement).getByTestId('frame')
    const list = getTabList(canvasElement)

    for (const [width, density] of [
      [600, 'inline'],
      [320, 'tight'],
      [240, 'icon'],
    ] as const) {
      frame.style.width = `${width}px`
      await waitFor(() => expect(list.dataset.density).toBe(density))

      const listRight = list.getBoundingClientRect().right
      for (const tab of list.querySelectorAll('[role="tab"]')) {
        expect(tab.getBoundingClientRect().right).toBeLessThanOrEqual(listRight + 0.5)
      }
    }

    // widening again restores the labels
    frame.style.width = '900px'
    await waitFor(() => expect(list.dataset.density).toBe('inline'))
  },
  render: () => <LeftPanelHarness doubleTabbed />,
} satisfies Story
