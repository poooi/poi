import type { Meta, StoryObj } from '@storybook/react-vite'

import { Icon } from '@blueprintjs/core'
import React, { useState } from 'react'
import { expect, fireEvent, userEvent, waitFor, within } from 'storybook/test'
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

// The parent sorts the user's arrangement first, then tabs, window plugins, and legacy
// handlers. The drawer renders that order and marks each mode.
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
            pin: {
              'window-map': { deltaX: 0, deltaY: 0, height: 600, width: 800 },
            },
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

export const MultiplePluginsGrouped = {
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(getRow(canvasElement, 'Dashboard')).toBeVisible())

    // Tabbed, window and legacy plugins keep their parent ordering.
    expect(
      Array.from(canvasElement.querySelectorAll('.bp6-menu-item')).map((row) =>
        row.textContent?.trim(),
      ),
    ).toEqual(['Dashboard', 'Quest Tracker', 'Map Overlay', 'Legacy Tools'])

    expect(
      getRow(canvasElement, 'Map Overlay').querySelector('[data-icon="applications"]'),
    ).not.toBeNull()
    expect(getRow(canvasElement, 'Map Overlay').querySelector('[data-icon="pin"]')).not.toBeNull()
    expect(
      getRow(canvasElement, 'Legacy Tools').querySelector('[data-icon="open-application"]'),
    ).not.toBeNull()

    // Tab plugins hand the selection to the tab area.
    await userEvent.click(getRow(canvasElement, 'Dashboard'))
    await waitFor(() => expect(getActions(canvasElement)).toContain('select:dashboard'))

    // Window plugins close the drawer and open a detached window.
    await userEvent.click(getRow(canvasElement, 'Map Overlay'))
    await waitFor(() => {
      expect(getActions(canvasElement)).toContain('close')
      expect(getActions(canvasElement)).toContain('window:window-map')
    })

    // Legacy plugins run their own click handler.
    await userEvent.click(getRow(canvasElement, 'Legacy Tools'))
    await waitFor(() => expect(getActions(canvasElement)).toContain('legacy:legacy-tools'))
  },
  render: () => <DrawerHarness />,
} satisfies Story

const getRowNames = (canvasElement: HTMLElement): (string | undefined)[] =>
  Array.from(canvasElement.querySelectorAll('.bp6-menu-item')).map((row) => row.textContent?.trim())

const dragOver = (canvasElement: HTMLElement, targetName: string) => {
  const target = getRow(canvasElement, targetName)
  fireEvent.dragEnter(target, { dataTransfer: new DataTransfer() })
  fireEvent.dragOver(target, { dataTransfer: new DataTransfer() })
}

export const Rearrange = {
  play: async ({ canvasElement }) => {
    const rearrange = i18next.t('setting:Rearrange')
    const stop = i18next.t('setting:Stop rearranging')

    // The context menu turns rearrange mode on; every tile shows a drag handle.
    fireEvent.contextMenu(getRow(canvasElement, 'Quest Tracker'))
    await userEvent.click(await within(document.body).findByText(rearrange))
    await waitFor(() =>
      expect(canvasElement.querySelectorAll('.plugin-drag-handle')).toHaveLength(4),
    )

    // Synthetic drag events skip the browser's own draggability check, so assert the CSS that
    // makes a real mouse drag start: global.css and the bootstrap themes turn it off for <a>.
    expect(
      getComputedStyle(getRow(canvasElement, 'Legacy Tools')).getPropertyValue('-webkit-user-drag'),
    ).toBe('element')

    // While rearranging, a click does not launch the plugin.
    await userEvent.click(getRow(canvasElement, 'Quest Tracker'))
    expect(getActions(canvasElement)).toBe('')

    // Dragging over a tile previews the move; dropping commits it to config.
    fireEvent.dragStart(getRow(canvasElement, 'Legacy Tools'), {
      dataTransfer: new DataTransfer(),
    })
    dragOver(canvasElement, 'Dashboard')
    await waitFor(() =>
      expect(getRowNames(canvasElement)).toEqual([
        'Legacy Tools',
        'Dashboard',
        'Quest Tracker',
        'Map Overlay',
      ]),
    )
    // Tiles that changed slots slide there instead of jumping.
    expect(
      getRow(canvasElement, 'Dashboard')
        .getAnimations()
        .map(({ id }) => id),
    ).toContain('plugin-reorder')
    fireEvent.drop(getRow(canvasElement, 'Legacy Tools'), { dataTransfer: new DataTransfer() })
    fireEvent.dragEnd(getRow(canvasElement, 'Legacy Tools'), { dataTransfer: new DataTransfer() })
    await waitFor(() =>
      expect(config.get('poi.plugin.order')).toEqual([
        'legacy-tools',
        'dashboard',
        'quests',
        'window-map',
      ]),
    )

    // A drag that ends without a drop (outside the grid, or Esc) reverts and saves nothing.
    fireEvent.dragStart(getRow(canvasElement, 'Dashboard'), { dataTransfer: new DataTransfer() })
    dragOver(canvasElement, 'Map Overlay')
    await waitFor(() => expect(getRowNames(canvasElement)[2]).toBe('Dashboard'))
    fireEvent.dragEnd(getRow(canvasElement, 'Dashboard'), { dataTransfer: new DataTransfer() })
    await waitFor(() =>
      expect(getRowNames(canvasElement)).toEqual([
        'Dashboard',
        'Quest Tracker',
        'Map Overlay',
        'Legacy Tools',
      ]),
    )
    expect(config.get('poi.plugin.order')).toEqual([
      'legacy-tools',
      'dashboard',
      'quests',
      'window-map',
    ])

    // The same menu item, now labelled to stop, leaves rearrange mode.
    fireEvent.contextMenu(getRow(canvasElement, 'Quest Tracker'))
    await userEvent.click(await within(document.body).findByText(stop))
    await waitFor(() => expect(canvasElement.querySelector('.plugin-drag-handle')).toBeNull())
    await userEvent.click(getRow(canvasElement, 'Quest Tracker'))
    await waitFor(() => expect(getActions(canvasElement)).toContain('select:quests'))
  },
  render: () => <DrawerHarness />,
} satisfies Story

export const DrawerOpenWithVibrant = {
  globals: { vibrant: 'on' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    // The drawer reveals itself with a 0.2s animation over the vibrant surface.
    await waitFor(() =>
      expect(
        canvas.getByText(i18next.t('main:Right-click a plugin for more options')),
      ).toBeVisible(),
    )
    expect(getRow(canvasElement, 'Dashboard')).toBeVisible()
    expect(getRow(canvasElement, 'Quest Tracker')).toBeVisible()
    expect(document.body.classList.contains('poi-vibrant')).toBe(true)

    await userEvent.click(getRow(canvasElement, 'Quest Tracker'))
    await waitFor(() => expect(getActions(canvasElement)).toContain('select:quests'))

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

export const EmptyDrawer = {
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
