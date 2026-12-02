import type { Meta, StoryObj } from '@storybook/react-vite'

import { Icon } from '@blueprintjs/core'
import React, { useState } from 'react'
import { expect, fireEvent, userEvent, waitFor, within } from 'storybook/test'
import { styled } from 'styled-components'
import i18next from 'views/env-parts/i18next'

import { createMockPlugin } from '../../../.storybook/fixtures/builders'
import { createPresetPortState } from '../../../.storybook/fixtures/presets'
import { NoPluginPlaceholder, PluginDropdownContent } from './plugin-dropdown-content'

const Frame = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
  width: 320px;
`

// Favourites are sorted first by the parent; the active one keeps its tab open.
const dashboardPlugin = createMockPlugin({
  author: 'poi team',
  displayIcon: <Icon icon="dashboard" />,
  displayName: 'Dashboard',
  id: 'dashboard',
  name: 'Dashboard',
  packageName: 'poi-plugin-dashboard',
  priority: 0,
})

const fleetViewerPlugin = createMockPlugin({
  author: 'poi team',
  displayIcon: <Icon icon="floppy-disk" />,
  displayName: 'Fleet Viewer',
  id: 'fleet-viewer',
  name: 'Fleet Viewer',
  packageName: 'poi-plugin-fleet-viewer',
  priority: 10,
})

const windowMapPlugin = createMockPlugin({
  author: 'poi team',
  displayIcon: <Icon icon="map" />,
  displayName: 'Map Overlay',
  id: 'window-map',
  name: 'Map Overlay',
  packageName: 'poi-plugin-window-map',
  priority: 20,
})

const legacyToolsPlugin = createMockPlugin({
  author: 'poi team',
  displayIcon: <Icon icon="wrench" />,
  displayName: 'Legacy Tools',
  id: 'legacy-tools',
  name: 'Legacy Tools',
  packageName: 'poi-plugin-legacy-tools',
  priority: 30,
})

// The parent filters disabled plugins out of `listedPlugins`; passing one here
// proves the menu renders whatever list it is given without crashing.
const disabledPlugin = createMockPlugin({
  author: 'poi team',
  displayIcon: <Icon icon="ban-circle" />,
  displayName: 'Disabled Plugin',
  enabled: false,
  id: 'disabled-plugin',
  name: 'Disabled Plugin',
  packageName: 'poi-plugin-disabled',
  priority: 40,
})

const listedPlugins = [
  dashboardPlugin,
  fleetViewerPlugin,
  windowMapPlugin,
  legacyToolsPlugin,
  disabledPlugin,
]

const windowModeIds = new Set([windowMapPlugin.id])

const ContentHarness = () => {
  const [lastAction, setLastAction] = useState('none')

  // Legacy plugins supply their own click handler instead of opening a tab.
  const plugins = listedPlugins.map((plugin) =>
    plugin.id === legacyToolsPlugin.id
      ? { ...plugin, handleClick: () => setLastAction(`legacy:${plugin.id}`) }
      : plugin,
  )

  return (
    <Frame>
      <PluginDropdownContent
        plugins={plugins}
        activeMainTab={dashboardPlugin.id}
        isWindowMode={(plugin) => windowModeIds.has(plugin.id)}
        onOpenWindow={(plugin) => setLastAction(`window:${plugin.id}`)}
        onSelectTab={(id) => setLastAction(`tab:${id}`)}
        handlePluginPin={(plugin) => setLastAction(`pin:${plugin.id}`)}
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
            favorite: { dashboard: true },
            pin: {
              'window-map': { deltaX: 0, deltaY: 0, height: 600, width: 800 },
            },
            windowmode: { 'window-map': true },
          },
        },
      },
    }),
  },
  title: 'Chrome/TabArea/PluginDropdownContent',
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

const getRow = (canvasElement: HTMLElement, name: string): HTMLElement => {
  const row = within(canvasElement).getByText(name).closest('.bp6-menu-item')
  expect(row).toBeInstanceOf(HTMLElement)
  if (!(row instanceof HTMLElement)) throw new Error(`plugin row "${name}" was not rendered`)
  return row
}

export const DisabledAndPinnedItems = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    // Every mode paints its own status icon, including favourite and pinned.
    const dashboardRow = getRow(canvasElement, 'Dashboard')
    expect(dashboardRow.querySelector('[data-icon="star"]')).not.toBeNull()
    expect(dashboardRow.id).toBe('')

    expect(getRow(canvasElement, 'Fleet Viewer').querySelector('[data-icon="star"]')).toBeNull()
    expect(
      getRow(canvasElement, 'Map Overlay').querySelector('[data-icon="applications"]'),
    ).not.toBeNull()
    expect(getRow(canvasElement, 'Map Overlay').querySelector('[data-icon="pin"]')).not.toBeNull()
    expect(
      getRow(canvasElement, 'Legacy Tools').querySelector('[data-icon="open-application"]'),
    ).not.toBeNull()

    // Disabled plugins are normally filtered by the parent, but the menu still
    // renders one safely if it is handed in.
    expect(canvas.getByText('Disabled Plugin')).toBeVisible()

    await userEvent.click(getRow(canvasElement, 'Fleet Viewer'))
    await waitFor(() =>
      expect(canvas.getByTestId('last-action').textContent).toBe('tab:fleet-viewer'),
    )

    await userEvent.click(getRow(canvasElement, 'Map Overlay'))
    await waitFor(() =>
      expect(canvas.getByTestId('last-action').textContent).toBe('window:window-map'),
    )

    await userEvent.click(getRow(canvasElement, 'Legacy Tools'))
    await waitFor(() =>
      expect(canvas.getByTestId('last-action').textContent).toBe('legacy:legacy-tools'),
    )

    // Right-clicking a row marks it a favourite, which the grid re-renders.
    fireEvent.contextMenu(getRow(canvasElement, 'Fleet Viewer'))
    const favourite = await within(document.body).findByText(i18next.t('setting:Favorite'))
    await userEvent.click(favourite)
    await waitFor(() =>
      expect(
        getRow(canvasElement, 'Fleet Viewer').querySelector('[data-icon="star"]'),
      ).not.toBeNull(),
    )

    // A pinned window plugin offers the inverse action in the same menu.
    fireEvent.contextMenu(getRow(canvasElement, 'Map Overlay'))
    const unpin = await within(document.body).findByText(i18next.t('setting:Unpin'))
    await userEvent.click(unpin)
    await waitFor(() =>
      expect(canvas.getByTestId('last-action').textContent).toBe('pin:window-map'),
    )
  },
  render: () => <ContentHarness />,
} satisfies Story

export const EmptyNoPlugins = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    expect(canvas.getByText(i18next.t('setting:No plugin found'))).toBeVisible()
    expect(canvas.getByText(i18next.t('setting:Install plugins in settings'))).toBeVisible()
    expect(canvasElement.querySelector('#no-plugin')).toBeInstanceOf(HTMLElement)
    expect(canvasElement.querySelector('.bp6-menu')).toBeNull()
  },
  render: () => (
    <Frame>
      <NoPluginPlaceholder />
    </Frame>
  ),
} satisfies Story
