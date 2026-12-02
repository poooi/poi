import type { Meta, StoryObj } from '@storybook/react-vite'
import type { Plugin } from 'views/services/plugin-manager'

import React, { useRef, useState } from 'react'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import { styled } from 'styled-components'
import i18next from 'views/env-parts/i18next'

import type { TabContentsUnionHandle } from './tab-contents-union'

import { createMockPlugin } from '../../../.storybook/fixtures/builders'
import { createPresetPortState } from '../../../.storybook/fixtures/presets'
import { RightPanel } from './right-panel'

const Frame = styled.div`
  height: 520px;
  width: 420px;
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

const tabbedPlugins = [dashboardPlugin, questsPlugin]

interface RightPanelHarnessProps {
  plugins?: Plugin[]
  initialPlugin?: string
}

const RightPanelHarness = ({
  plugins = tabbedPlugins,
  initialPlugin = dashboardPlugin.id,
}: RightPanelHarnessProps) => {
  const [activePluginName, setActivePluginName] = useState(initialPlugin)
  const tabKeyUnionRef = useRef<TabContentsUnionHandle>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)

  const activePlugin = plugins.find((plugin) => plugin.id === activePluginName) ?? plugins[0] ?? {}

  return (
    <Frame>
      <RightPanel
        activePluginName={activePluginName}
        activePlugin={activePlugin}
        tabbedPlugins={plugins}
        listedPlugins={plugins}
        activeMainTab={activePluginName}
        isWindowMode={() => false}
        onOpenWindow={() => undefined}
        onSelectTab={setActivePluginName}
        handlePluginPin={() => undefined}
        tabKeyUnionRef={tabKeyUnionRef}
        triggerRef={triggerRef}
      />
    </Frame>
  )
}

const meta = {
  parameters: {
    layout: 'centered',
    portState: createPresetPortState(),
  },
  title: 'Chrome/TabArea/RightPanel',
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

export const ActivePluginTab = {
  parameters: {
    a11y: {
      // The open drawer shows the production context-menu hint with an
      // icon-only dismiss Button (axe button-name).
      test: 'todo',
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    expect(canvas.getByText('Dashboard plugin content')).toBeVisible()

    await userEvent.click(canvas.getByRole('button', { name: 'Dashboard' }))
    await waitFor(() =>
      expect(
        canvas.getByText(i18next.t('main:Right-click a plugin for more options')),
      ).toBeVisible(),
    )

    await userEvent.click(canvas.getByText('Quest Tracker'))
    await waitFor(() => expect(canvas.getByText('Quest tracker content')).toBeVisible())
    await waitFor(() =>
      expect(
        canvas.queryByText(i18next.t('main:Right-click a plugin for more options')),
      ).toBeNull(),
    )
    expect(canvas.getByRole('button', { name: 'Quest Tracker' })).toBeVisible()

    // The drawer can also re-select the already active plugin.
    await userEvent.click(canvas.getByRole('button', { name: 'Quest Tracker' }))
    await waitFor(() => expect(canvas.getByText('Dashboard')).toBeVisible())
    await userEvent.click(canvas.getByText('Dashboard'))
    await waitFor(() => expect(canvas.getByText('Dashboard plugin content')).toBeVisible())
    expect(canvas.getByRole('button', { name: 'Dashboard' })).toBeVisible()
  },
  render: () => <RightPanelHarness />,
} satisfies Story

export const EmptyState = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    expect(canvas.getByText(i18next.t('setting:No plugin found'))).toBeVisible()
    expect(canvas.getByText(i18next.t('setting:Install plugins in settings'))).toBeVisible()
    expect(canvas.getByRole('button', { name: i18next.t('others:Plugins') })).toBeVisible()
  },
  render: () => <RightPanelHarness plugins={[]} initialPlugin="" />,
} satisfies Story
