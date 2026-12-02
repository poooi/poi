import type { Meta, StoryObj } from '@storybook/react-vite'

import React, { useState } from 'react'
import { expect, fn, userEvent, waitFor, within } from 'storybook/test'
import { styled } from 'styled-components'
import { getStore } from 'views/create-store'
import i18next from 'views/env-parts/i18next'
import pluginManager from 'views/services/plugin-manager'

import { createMockPlugin } from '../../../../.storybook/fixtures/builders'
import { PluginItem } from './plugin-item'

const Stack = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
  width: 560px;
`

const enabledPlugin = createMockPlugin({
  author: 'poi team',
  displayName: 'Sortie Helper',
  id: 'sortie-helper',
  packageName: 'poi-plugin-sortie-helper',
})

const disabledPlugin = createMockPlugin({
  author: 'poi team',
  displayName: 'Fleet Viewer',
  enabled: false,
  id: 'fleet-viewer',
  packageName: 'poi-plugin-fleet-viewer',
})

const outdatedPlugin = createMockPlugin({
  author: 'poi team',
  displayName: 'Quest Tracker',
  id: 'quest-tracker',
  isOutdated: true,
  latestVersion: '2.1.0',
  packageName: 'poi-plugin-quest-tracker',
  version: '2.0.0',
})

const brokenPlugin = createMockPlugin({
  author: 'poi team',
  displayName: 'Damage Report',
  id: 'damage-report',
  isBroken: true,
  packageName: 'poi-plugin-damage-report',
})

/**
 * Production compares the installed version with the bundled support floor.
 * The bundled floor is `v0.0.0`, so a prerelease is the installed-version case
 * that still sorts below it and reports NEEDUPDATE. This is independent of the
 * update-available badge above: `isOutdated` stays false.
 */
const belowMinimumPlugin = createMockPlugin({
  author: 'poi team',
  displayName: 'Outdated Recorder',
  id: 'outdated-recorder',
  isOutdated: false,
  packageName: 'poi-plugin-akashic-records',
  version: '0.0.0-alpha.1',
})

const installablePlugin = createMockPlugin({
  author: 'poi team',
  displayName: 'New Plugin',
  id: 'new-plugin',
  isInstalled: false,
  packageName: 'poi-plugin-new',
})

/**
 * A plugin can expose several settings rows at once: window mode, auto-switch,
 * background process (detached window) and a plugin-owned settings page.
 */
const configurablePlugin = createMockPlugin({
  author: 'poi team',
  displayName: 'Windowed Plugin',
  id: 'windowed-plugin',
  packageName: 'poi-plugin-windowed',
  reactClass: () => <div>Windowed plugin content</div>,
  settingsClass: () => <div>Windowed plugin settings</div>,
  switchPluginPath: ['main'],
  windowURL: 'about:blank',
})

/**
 * Production has no separate "needs restart" plugin status. A plugin that is
 * newer than the main process supports (or otherwise needs a rollback) is
 * reported as BROKEN and offers Reload, the closest production action.
 */
const rollbackPlugin = createMockPlugin({
  author: 'poi team',
  displayName: 'Legacy Viewer',
  id: 'legacy-viewer',
  isOutdated: true,
  latestVersion: '1.4.0',
  needRollback: true,
  packageName: 'poi-plugin-legacy-viewer',
  version: '2.0.0',
})

const PluginItemHarness = () => {
  const [lastAction, setLastAction] = useState('none')

  return (
    <Stack>
      <PluginItem
        plugin={enabledPlugin}
        onEnable={() => setLastAction('enable:sortie-helper')}
        onRemove={() => setLastAction('remove:sortie-helper')}
      />
      <PluginItem
        plugin={disabledPlugin}
        onEnable={() => setLastAction('enable:fleet-viewer')}
        onRemove={() => setLastAction('remove:fleet-viewer')}
      />
      <PluginItem
        plugin={outdatedPlugin}
        onEnable={() => setLastAction('enable:quest-tracker')}
        onUpdate={() => setLastAction('update:quest-tracker')}
      />
      <PluginItem plugin={brokenPlugin} onReload={() => setLastAction('reload:damage-report')} />
      <PluginItem
        installable
        plugin={installablePlugin}
        onInstall={() => setLastAction('install:new-plugin')}
      />
      <output data-testid="last-action">{lastAction}</output>
    </Stack>
  )
}

const enabledToggle = fn()
const disabledToggle = fn()
const disabledRemove = fn()
const updateRequested = fn()
const reloadRequested = fn()
const belowMinimumToggle = fn()

const getCard = (canvasElement: HTMLElement, index: number): HTMLElement => {
  const card = canvasElement.querySelectorAll('.plugin-item')[index]
  expect(card).toBeInstanceOf(HTMLElement)
  if (!(card instanceof HTMLElement)) throw new Error(`plugin card ${index} was not rendered`)
  return card
}

const getControlButton = (card: HTMLElement, index: number): HTMLElement => {
  const button = card.querySelectorAll('.plugin-control button')[index]
  expect(button).toBeInstanceOf(HTMLElement)
  if (!(button instanceof HTMLElement)) throw new Error(`control button ${index} was not rendered`)
  return button
}

const clickControl = async (card: HTMLElement, index: number) => {
  await userEvent.click(getControlButton(card, index))
}

const meta = {
  parameters: {
    a11y: {
      // Production plugin cards use icon-only enable/remove/update buttons whose
      // meaning is only in a Tooltip (axe button-name). Legacy markup, left
      // as-is.
      test: 'todo',
    },
    layout: 'centered',
  },
  title: 'Settings/Plugin/PluginItem',
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

export const PluginStates = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    expect(canvas.getAllByText('Sortie Helper')[0]).toBeVisible()
    expect(canvas.getByText(/Available/)).toBeVisible()
    expect(canvas.queryByText(i18next.t('setting:Outdated'))).toBeNull()
    expect(canvas.queryByText(i18next.t('setting:Reload'))).toBeNull()

    await clickControl(getCard(canvasElement, 0), 0)
    await waitFor(() =>
      expect(canvas.getByTestId('last-action').textContent).toBe('enable:sortie-helper'),
    )

    await clickControl(getCard(canvasElement, 0), 1)
    await waitFor(() =>
      expect(canvas.getByTestId('last-action').textContent).toBe('remove:sortie-helper'),
    )

    await clickControl(getCard(canvasElement, 1), 0)
    await waitFor(() =>
      expect(canvas.getByTestId('last-action').textContent).toBe('enable:fleet-viewer'),
    )

    await clickControl(getCard(canvasElement, 3), 0)
    await waitFor(() =>
      expect(canvas.getByTestId('last-action').textContent).toBe('reload:damage-report'),
    )

    await clickControl(getCard(canvasElement, 4), 0)
    await waitFor(() =>
      expect(canvas.getByTestId('last-action').textContent).toBe('install:new-plugin'),
    )

    const updateButton = getCard(canvasElement, 2)
      .querySelectorAll('.plugin-meta .bp6-button')
      .item(2)
    expect(updateButton).toBeInstanceOf(HTMLElement)
    if (!(updateButton instanceof HTMLElement)) return
    await userEvent.click(updateButton)
    await waitFor(() =>
      expect(canvas.getByTestId('last-action').textContent).toBe('update:quest-tracker'),
    )
  },
  render: () => <PluginItemHarness />,
} satisfies Story

export const PluginItemEnabled = {
  play: async ({ canvasElement }) => {
    enabledToggle.mockClear()
    const canvas = within(canvasElement)
    const card = getCard(canvasElement, 0)

    expect(canvas.getByText('Windowed Plugin')).toBeVisible()
    expect(canvas.getByText('Windowed plugin settings')).not.toBeVisible()

    // The first control is the settings gear. Opening it reveals the item's
    // config-backed rows.
    await clickControl(card, 0)
    const windowMode = await within(card).findByRole('checkbox', {
      name: i18next.t('setting:Open plugin in new window'),
    })
    const autoSwitch = within(card).getByRole('checkbox', {
      name: i18next.t('setting:Enable auto switch'),
    })
    const background = within(card).getByRole('checkbox', {
      name: i18next.t(
        'setting:Keep plugin process running in background (re-enable to apply changes)',
      ),
    })

    await waitFor(() => expect(within(card).getByText('Windowed plugin settings')).toBeVisible())
    expect(windowMode).not.toBeChecked()
    expect(autoSwitch).toBeChecked()
    expect(background).toBeChecked()
    expect(within(card).getByText('Windowed plugin settings')).toBeVisible()

    await userEvent.click(windowMode)
    await waitFor(() => expect(getStore('config.poi.plugin.windowmode.windowed-plugin')).toBe(true))

    await userEvent.click(autoSwitch)
    await waitFor(() => expect(getStore('config.poi.autoswitch.windowed-plugin')).toBe(false))

    await userEvent.click(background)
    await waitFor(() =>
      expect(getStore('config.poi.plugin.background.windowed-plugin')).toBe(false),
    )

    const disableButton = getControlButton(card, 1)
    await userEvent.hover(disableButton)
    await waitFor(() =>
      expect(within(document.body).getByText(i18next.t('setting:Disable'))).toBeVisible(),
    )
    await userEvent.click(disableButton)
    await waitFor(() => expect(enabledToggle).toHaveBeenCalledOnce())
  },
  render: () => (
    <Stack>
      <PluginItem plugin={configurablePlugin} onEnable={enabledToggle} />
    </Stack>
  ),
} satisfies Story

export const PluginItemDisabled = {
  play: async ({ canvasElement }) => {
    disabledToggle.mockClear()
    disabledRemove.mockClear()
    const canvas = within(canvasElement)
    const card = getCard(canvasElement, 0)

    expect(canvas.getByText('Fleet Viewer')).toBeVisible()
    const enableButton = getControlButton(card, 0)
    await userEvent.hover(enableButton)
    await waitFor(() =>
      expect(within(document.body).getByText(i18next.t('setting:Enable'))).toBeVisible(),
    )
    await userEvent.click(enableButton)
    await waitFor(() => expect(disabledToggle).toHaveBeenCalledOnce())

    const removeButton = getControlButton(card, 1)
    await userEvent.hover(removeButton)
    await waitFor(() =>
      expect(within(document.body).getByText(i18next.t('setting:Remove'))).toBeVisible(),
    )
    await userEvent.click(removeButton)
    await waitFor(() => expect(disabledRemove).toHaveBeenCalledOnce())
  },
  render: () => (
    <Stack>
      <PluginItem plugin={disabledPlugin} onEnable={disabledToggle} onRemove={disabledRemove} />
    </Stack>
  ),
} satisfies Story

export const PluginItemUpdateAvailable = {
  play: async ({ canvasElement }) => {
    updateRequested.mockClear()
    const canvas = within(canvasElement)
    const card = getCard(canvasElement, 0)

    expect(canvas.getByText('Quest Tracker')).toBeVisible()
    expect(canvas.getByText('2.0.0')).toBeVisible()
    const updateButton = card.querySelectorAll('.plugin-meta .bp6-button').item(2)
    expect(updateButton).toBeInstanceOf(HTMLElement)
    if (!(updateButton instanceof HTMLElement)) throw new Error('update button not rendered')
    expect(updateButton.textContent).toContain(i18next.t('setting:Available'))
    expect(updateButton.textContent).toContain('2.1.0')
    expect(updateButton).toBeEnabled()

    await userEvent.click(updateButton)
    await waitFor(() => expect(updateRequested).toHaveBeenCalledOnce())
  },
  render: () => (
    <Stack>
      <PluginItem plugin={outdatedPlugin} onUpdate={updateRequested} />
    </Stack>
  ),
} satisfies Story

export const PluginItemBelowMinimum = {
  play: async ({ canvasElement }) => {
    belowMinimumToggle.mockClear()
    const canvas = within(canvasElement)
    const card = getCard(canvasElement, 0)

    // Exercise the manager's production status check, not a copied flag.
    expect(pluginManager.getStatusOfPlugin(belowMinimumPlugin)).toBe(pluginManager.NEEDUPDATE)

    expect(canvas.getByText('Outdated Recorder')).toBeVisible()
    expect(canvas.getByText('0.0.0-alpha.1')).toBeVisible()
    // This is a support-floor failure, not an available update.
    expect(canvas.queryByText(/Available/)).toBeNull()

    // NEEDUPDATE renders the Outdated toggle and disables it, so the enable
    // callback must not fire even if the control receives a click.
    const outdatedToggle = getControlButton(card, 0)
    expect(outdatedToggle).toBeDisabled()
    await userEvent.click(outdatedToggle)
    expect(belowMinimumToggle).not.toHaveBeenCalled()
  },
  render: () => (
    <Stack>
      <PluginItem plugin={belowMinimumPlugin} onEnable={belowMinimumToggle} />
    </Stack>
  ),
} satisfies Story

export const PluginItemNeedRestart = {
  play: async ({ canvasElement }) => {
    reloadRequested.mockClear()
    const canvas = within(canvasElement)
    const card = getCard(canvasElement, 0)

    expect(canvas.getByText('Legacy Viewer')).toBeVisible()
    expect(canvas.getByText('2.0.0')).toBeVisible()
    expect(canvas.getByText(/1\.4\.0/)).toBeVisible()

    const reloadButton = getControlButton(card, 0)
    await userEvent.hover(reloadButton)
    await waitFor(() =>
      expect(within(document.body).getByText(i18next.t('setting:Reload'))).toBeVisible(),
    )
    await userEvent.click(reloadButton)
    await waitFor(() => expect(reloadRequested).toHaveBeenCalledOnce())
  },
  render: () => (
    <Stack>
      <PluginItem plugin={rollbackPlugin} onReload={reloadRequested} />
    </Stack>
  ),
} satisfies Story
