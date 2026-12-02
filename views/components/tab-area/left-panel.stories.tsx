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

const LeftPanelHarness = () => {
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
    <Frame>
      <LeftPanel
        doubleTabbed={false}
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
  parameters: {
    a11y: {
      // The production nav renders an icon-only plugin drawer button and an
      // icon-only compact settings tab (axe button-name / link-name), and the
      // mounted Overview / Fleet / Settings panes carry their own known
      // icon-only and unnamed-progressbar issues.
      test: 'todo',
    },
  },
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
