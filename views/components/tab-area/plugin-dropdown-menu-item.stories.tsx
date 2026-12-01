import type { Meta, StoryObj } from '@storybook/react-vite'

import { Icon, Menu } from '@blueprintjs/core'
import React, { useState } from 'react'
import { expect, fireEvent, userEvent, waitFor, within } from 'storybook/test'
import { styled } from 'styled-components'
import { getStore } from 'views/create-store'
import i18next from 'views/env-parts/i18next'

import { createMockPlugin } from '../../../.storybook/fixtures/builders'
import { createPresetPortState } from '../../../.storybook/fixtures/presets'
import PluginDropdownMenuItem from './plugin-dropdown-menu-item'

const Frame = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
  width: 260px;
`

const tabPlugin = createMockPlugin({
  author: 'poi team',
  displayIcon: <Icon icon="dashboard" />,
  displayName: 'Tab Plugin',
  id: 'tab-plugin',
  name: 'Tab Plugin',
  packageName: 'poi-plugin-tab',
})

const windowPlugin = createMockPlugin({
  author: 'poi team',
  displayIcon: <Icon icon="floppy-disk" />,
  displayName: 'Window Plugin',
  id: 'window-plugin',
  name: 'Window Plugin',
  packageName: 'poi-plugin-window',
})

const legacyPlugin = createMockPlugin({
  author: 'poi team',
  displayIcon: <Icon icon="wrench" />,
  displayName: 'Legacy Plugin',
  handleClick: () => undefined,
  id: 'legacy-plugin',
  name: 'Legacy Plugin',
  packageName: 'poi-plugin-legacy',
})

const favouritePlugin = createMockPlugin({
  author: 'poi team',
  displayIcon: <Icon icon="tick" />,
  displayName: 'Favourite Plugin',
  id: 'favourite-plugin',
  name: 'Favourite Plugin',
  packageName: 'poi-plugin-favourite',
})

const MenuHarness = () => {
  const [lastAction, setLastAction] = useState('none')

  return (
    <Frame>
      <Menu>
        <PluginDropdownMenuItem
          plugin={tabPlugin}
          onClick={() => setLastAction('select:tab-plugin')}
          handlePluginPin={(plugin) => setLastAction(`pin:${plugin.id}`)}
        />
        <PluginDropdownMenuItem
          plugin={windowPlugin}
          onClick={() => setLastAction('select:window-plugin')}
          handlePluginPin={(plugin) => setLastAction(`pin:${plugin.id}`)}
        />
        <PluginDropdownMenuItem
          plugin={legacyPlugin}
          onClick={() => setLastAction('select:legacy-plugin')}
          handlePluginPin={(plugin) => setLastAction(`pin:${plugin.id}`)}
        />
        <PluginDropdownMenuItem
          plugin={favouritePlugin}
          onClick={() => setLastAction('select:favourite-plugin')}
          handlePluginPin={(plugin) => setLastAction(`pin:${plugin.id}`)}
        />
      </Menu>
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
            favorite: { 'favourite-plugin': true },
            pin: { 'window-plugin': { deltaX: 0, deltaY: 0, width: 640, height: 480 } },
            windowmode: { 'window-plugin': true },
          },
        },
      },
    }),
  },
  title: 'Chrome/TabArea/PluginDropdownMenuItem',
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

const getRow = (canvasElement: HTMLElement, name: string): HTMLElement => {
  const row = within(canvasElement).getByText(name).closest('.bp6-menu-item')
  expect(row).toBeInstanceOf(HTMLElement)
  if (!(row instanceof HTMLElement)) throw new Error(`menu item "${name}" was not rendered`)
  return row
}

const openContextMenu = async (canvasElement: HTMLElement, name: string, label: string) => {
  fireEvent.contextMenu(getRow(canvasElement, name))
  // The open popover is the only place the action label exists; the harness
  // menu itself also has role="menu", so wait on the label rather than the role.
  return within(document.body).findByText(label)
}

const clickContextMenuItem = async (label: string) => {
  const item = await within(document.body).findByText(label)
  await userEvent.click(item)
  await waitFor(() => expect(within(document.body).queryByText(label)).toBeNull())
}

export const ModeIcons = {
  play: async ({ canvasElement }) => {
    const tabRow = getRow(canvasElement, 'Tab Plugin')
    expect(tabRow.querySelector('[data-icon="applications"]')).toBeNull()
    expect(tabRow.querySelector('[data-icon="open-application"]')).toBeNull()

    const windowRow = getRow(canvasElement, 'Window Plugin')
    expect(windowRow.querySelector('[data-icon="applications"]')).not.toBeNull()
    expect(windowRow.querySelector('[data-icon="pin"]')).not.toBeNull()

    const legacyRow = getRow(canvasElement, 'Legacy Plugin')
    expect(legacyRow.querySelector('[data-icon="open-application"]')).not.toBeNull()

    const favouriteRow = getRow(canvasElement, 'Favourite Plugin')
    expect(favouriteRow.querySelector('.bp6-menu-item-label [data-icon="star"]')).not.toBeNull()
  },
  render: () => <MenuHarness />,
} satisfies Story

export const ContextMenuActions = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    await userEvent.click(getRow(canvasElement, 'Tab Plugin'))
    await waitFor(() =>
      expect(canvas.getByTestId('last-action').textContent).toBe('select:tab-plugin'),
    )

    // A tab plugin can be sent to a window; the row mode follows the config.
    await openContextMenu(canvasElement, 'Tab Plugin', i18next.t('setting:Open in window'))
    await clickContextMenuItem(i18next.t('setting:Open in window'))
    await waitFor(() => expect(getStore('config.poi.plugin.windowmode.tab-plugin')).toBe(true))
    await waitFor(() =>
      expect(
        getRow(canvasElement, 'Tab Plugin').querySelector('[data-icon="applications"]'),
      ).not.toBeNull(),
    )

    // Window mode exposes pinning and the way back to a tab.
    await openContextMenu(canvasElement, 'Tab Plugin', i18next.t('setting:Pin'))
    await clickContextMenuItem(i18next.t('setting:Pin'))
    await waitFor(() =>
      expect(canvas.getByTestId('last-action').textContent).toBe('pin:tab-plugin'),
    )

    await openContextMenu(canvasElement, 'Tab Plugin', i18next.t('setting:Open in tab'))
    await clickContextMenuItem(i18next.t('setting:Open in tab'))
    await waitFor(() => expect(getStore('config.poi.plugin.windowmode.tab-plugin')).toBe(false))
    await waitFor(() =>
      expect(
        getRow(canvasElement, 'Tab Plugin').querySelector('[data-icon="applications"]'),
      ).toBeNull(),
    )

    // Favourites are a per-plugin boolean in config.
    await openContextMenu(canvasElement, 'Favourite Plugin', i18next.t('setting:Unfavorite'))
    await clickContextMenuItem(i18next.t('setting:Unfavorite'))
    await waitFor(() => expect(getStore('config.poi.plugin.favorite.favourite-plugin')).toBe(false))
    await waitFor(() =>
      expect(
        getRow(canvasElement, 'Favourite Plugin').querySelector(
          '.bp6-menu-item-label [data-icon="star"]',
        ),
      ).toBeNull(),
    )
  },
  render: () => <MenuHarness />,
} satisfies Story
