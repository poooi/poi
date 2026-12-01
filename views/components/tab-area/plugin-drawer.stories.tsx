import type { Meta, StoryObj } from '@storybook/react-vite'

import { Icon } from '@blueprintjs/core'
import React, { useState } from 'react'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import { styled } from 'styled-components'
import { config } from 'views/env'
import i18next from 'views/env-parts/i18next'

import { createMockPlugin } from '../../../.storybook/fixtures/builders'
import { createPresetPortState } from '../../../.storybook/fixtures/presets'
import { PluginDrawer } from './plugin-drawer'

const Frame = styled.div`
  height: 420px;
  position: relative;
  width: 340px;
`

const dashboardPlugin = createMockPlugin({
  author: 'poi team',
  displayIcon: <Icon icon="dashboard" />,
  displayName: 'Dashboard',
  id: 'dashboard',
  name: 'Dashboard',
  packageName: 'poi-plugin-dashboard',
})

const questsPlugin = createMockPlugin({
  author: 'poi team',
  displayIcon: <Icon icon="clipboard" />,
  displayName: 'Quest Tracker',
  id: 'quests',
  name: 'Quest Tracker',
  packageName: 'poi-plugin-quests',
  priority: 10,
})

const windowPlugin = createMockPlugin({
  author: 'poi team',
  displayIcon: <Icon icon="map" />,
  displayName: 'Map Overlay',
  id: 'window-map',
  name: 'Map Overlay',
  packageName: 'poi-plugin-window-map',
  priority: 20,
})

const legacyPlugin = createMockPlugin({
  author: 'poi team',
  displayIcon: <Icon icon="wrench" />,
  displayName: 'Legacy Tools',
  id: 'legacy-tools',
  name: 'Legacy Tools',
  packageName: 'poi-plugin-legacy-tools',
  priority: 30,
})

const listedPlugins = [dashboardPlugin, questsPlugin, windowPlugin, legacyPlugin]

const DrawerHarness = () => {
  const [actions, setActions] = useState<string[]>([])
  const record = (action: string) => setActions((prev) => [...prev, action])

  // Legacy plugins supply their own click handler instead of opening a tab.
  const plugins = listedPlugins.map((plugin) =>
    plugin.id === legacyPlugin.id
      ? { ...plugin, handleClick: () => record(`legacy:${plugin.id}`) }
      : plugin,
  )

  return (
    <Frame>
      <PluginDrawer
        plugins={plugins}
        activeMainTab={dashboardPlugin.id}
        isWindowMode={(plugin) => plugin.id === windowPlugin.id}
        onOpenWindow={(plugin) => record(`window:${plugin.id}`)}
        onSelectTab={(id) => record(`tab:${id}`)}
        handlePluginPin={(plugin) => record(`pin:${plugin.id}`)}
        onSelect={(plugin) => record(`select:${plugin.id}`)}
        onClose={() => record('close')}
        onCloseAnimationEnd={() => record('close-animation-end')}
      />
      <output data-testid="actions">{actions.join(',')}</output>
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
    }),
  },
  title: 'Chrome/TabArea/PluginDrawer',
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

const getRow = (canvasElement: HTMLElement, name: string): HTMLElement => {
  const row = within(canvasElement).getByText(name).closest('.bp6-menu-item')
  expect(row).toBeInstanceOf(HTMLElement)
  if (!(row instanceof HTMLElement)) throw new Error(`plugin drawer row "${name}" was not rendered`)
  return row
}

const getActions = (canvasElement: HTMLElement): string =>
  within(canvasElement).getByTestId('actions').textContent ?? ''

export const OpenDrawer = {
  globals: { vibrant: 'on' },
  parameters: {
    a11y: {
      // The context-menu hint uses the production icon-only dismiss Button,
      // whose meaning is only carried by a Tooltip (axe button-name).
      test: 'todo',
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    // The drawer reveals itself with a 0.2s animation.
    await waitFor(() =>
      expect(
        canvas.getByText(i18next.t('main:Right-click a plugin for more options')),
      ).toBeVisible(),
    )
    expect(getRow(canvasElement, 'Dashboard')).toBeVisible()
    expect(getRow(canvasElement, 'Quest Tracker')).toBeVisible()

    await userEvent.click(getRow(canvasElement, 'Quest Tracker'))
    await waitFor(() => expect(getActions(canvasElement)).toContain('select:quests'))

    // Window plugins close the drawer and open a detached window.
    await userEvent.click(getRow(canvasElement, 'Map Overlay'))
    await waitFor(() => {
      expect(getActions(canvasElement)).toContain('close')
      expect(getActions(canvasElement)).toContain('window:window-map')
    })

    // Legacy plugins close the drawer and run their own click handler.
    await userEvent.click(getRow(canvasElement, 'Legacy Tools'))
    await waitFor(() => expect(getActions(canvasElement)).toContain('legacy:legacy-tools'))

    const dismiss = canvasElement.querySelector('.plugin-context-menu-hint button')
    expect(dismiss).toBeInstanceOf(HTMLElement)
    if (!(dismiss instanceof HTMLElement)) throw new Error('hint dismiss button was not rendered')
    await userEvent.click(dismiss)
    await waitFor(() => expect(config.get('poi.misc.pluginContextMenuHintDismissed')).toBe(true))
    await waitFor(() =>
      expect(
        canvas.queryByText(i18next.t('main:Right-click a plugin for more options')),
      ).toBeNull(),
    )
  },
  render: () => <DrawerHarness />,
} satisfies Story

export const Empty = {
  parameters: {
    a11y: {
      // Production renders a NonIdealState (h4 heading) directly inside the
      // Menu's role="menu" list, which axe reports as aria-required-children.
      // Legacy markup, left as-is.
      test: 'todo',
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await waitFor(() =>
      expect(canvas.getByText(i18next.t('setting:No plugin found'))).toBeVisible(),
    )
    expect(canvas.getByText(i18next.t('setting:Install plugins in settings'))).toBeVisible()
  },
  render: () => (
    <Frame>
      <PluginDrawer
        plugins={[]}
        activeMainTab=""
        isWindowMode={() => false}
        onOpenWindow={() => undefined}
        onSelectTab={() => undefined}
        handlePluginPin={() => undefined}
        onSelect={() => undefined}
        onClose={() => undefined}
        onCloseAnimationEnd={() => undefined}
      />
    </Frame>
  ),
} satisfies Story
