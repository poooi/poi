import type { Meta, StoryObj } from '@storybook/react-vite'
import type { BundlePluginMeta } from 'views/services/plugin-manager/types'

import React, { useState } from 'react'
import { expect, fn, userEvent, waitFor, within } from 'storybook/test'
import { styled } from 'styled-components'
import { getStore } from 'views/create-store'
import i18next from 'views/env-parts/i18next'
import pluginManager from 'views/services/plugin-manager'

import { createMockPlugin } from '../../../../.storybook/fixtures/builders'
import { pluginRowAnchor } from '../navigation'
import { PluginItem } from './plugin-item'
import { RecommendedItem } from './recommended-item'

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
  state: 'broken',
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

const recommendedMeta: BundlePluginMeta = {
  author: 'poi team',
  description: {
    'en-US': 'Shows the next map node before you advance.',
    'ja-JP': 'Shows the next map node before you advance.',
    'ko-KR': 'Shows the next map node before you advance.',
    'zh-CN': 'Shows the next map node before you advance.',
    'zh-TW': 'Shows the next map node before you advance.',
  },
  icon: 'fa/compass',
  link: 'https://github.com/poooi',
  name: {
    'en-US': 'New Plugin',
    'ja-JP': 'New Plugin',
    'ko-KR': 'New Plugin',
    'zh-CN': 'New Plugin',
    'zh-TW': 'New Plugin',
  },
  version: '1.0.0',
}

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
 * A plugin newer than this poi supports is `incompatible`: its `latestVersion` names the version
 * to roll back to, which the row offers to install; Reload stays in the row menu.
 */
const rollbackPlugin = createMockPlugin({
  author: 'poi team',
  displayName: 'Legacy Viewer',
  id: 'legacy-viewer',
  isOutdated: true,
  latestVersion: '1.4.0',
  state: 'incompatible',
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
      <RecommendedItem
        meta={recommendedMeta}
        packageName="poi-plugin-new"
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

const getEnableSwitch = (card: HTMLElement): HTMLInputElement => {
  const input = card.querySelector('.plugin-enable input')
  if (!(input instanceof HTMLInputElement)) throw new Error('enable switch was not rendered')
  return input
}

/** Opens a row's ⋯ menu and clicks the item with this text. */
const clickMenuItem = async (card: HTMLElement, text: string) => {
  const trigger = card.querySelector('.plugin-menu')
  if (!(trigger instanceof HTMLElement)) throw new Error('row menu was not rendered')
  await userEvent.click(trigger)
  const item = await within(document.body).findByRole('menuitem', { name: text })
  await userEvent.click(item)
}

/** Opens a row's ⋯ menu, reads its item labels, then closes it again. */
const readMenuItems = async (card: HTMLElement) => {
  const trigger = card.querySelector('.plugin-menu')
  if (!(trigger instanceof HTMLElement)) throw new Error('row menu was not rendered')
  await userEvent.click(trigger)
  const items = await within(document.body).findAllByRole('menuitem')
  const names = items.map((item) => item.textContent ?? '')
  await userEvent.keyboard('{Escape}')
  return names
}

const meta = {
  parameters: {
    layout: 'centered',
  },
  title: 'Settings/Plugin/PluginItem',
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

export const PluginStates = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const lastAction = () => canvas.getByTestId('last-action').textContent

    expect(canvas.getByText('Sortie Helper')).toBeVisible()
    expect(canvas.getByText(i18next.t('setting:plugin-status-disabled'))).toBeVisible()
    expect(canvas.getByText(i18next.t('setting:plugin-status-broken'))).toBeVisible()

    await userEvent.click(getEnableSwitch(getCard(canvasElement, 0)))
    await waitFor(() => expect(lastAction()).toBe('enable:sortie-helper'))

    await clickMenuItem(getCard(canvasElement, 0), i18next.t('setting:plugin-remove-ellipsis'))
    await waitFor(() => expect(lastAction()).toBe('remove:sortie-helper'))

    await userEvent.click(getEnableSwitch(getCard(canvasElement, 1)))
    await waitFor(() => expect(lastAction()).toBe('enable:fleet-viewer'))

    // A broken plugin cannot be switched; its fix is the Reload button in the row.
    expect(getEnableSwitch(getCard(canvasElement, 3))).toBeDisabled()
    await userEvent.click(
      within(getCard(canvasElement, 3)).getByRole('button', { name: i18next.t('setting:Reload') }),
    )
    await waitFor(() => expect(lastAction()).toBe('reload:damage-report'))

    await userEvent.click(
      within(getCard(canvasElement, 4)).getByRole('button', {
        name: i18next.t('setting:plugin-install-name', { name: 'New Plugin' }),
      }),
    )
    await waitFor(() => expect(lastAction()).toBe('install:new-plugin'))
    // A recommended row can be scrolled to by package name, as installed rows can.
    expect(document.getElementById(pluginRowAnchor('poi-plugin-new'))).toBe(
      getCard(canvasElement, 4),
    )

    await userEvent.click(
      within(getCard(canvasElement, 2)).getByRole('button', { name: /2\.1\.0/ }),
    )
    await waitFor(() => expect(lastAction()).toBe('update:quest-tracker'))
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

    // A healthy row has no fix to offer: Reload stays in the ⋯ menu, not the row.
    expect(card.querySelector('.plugin-row-action')).toBeNull()
    expect(await readMenuItems(card)).toContain(i18next.t('setting:Reload'))

    // The name opens the row's details: the config-backed switches, then the plugin's own
    // settings.
    const toggle = card.querySelector('.plugin-name-toggle')
    if (!(toggle instanceof HTMLElement)) throw new Error('name toggle was not rendered')
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(toggle)
    await waitFor(() => expect(toggle).toHaveAttribute('aria-expanded', 'true'))
    await waitFor(() => expect(within(card).getByText('Windowed plugin settings')).toBeVisible())

    const windowMode = within(card).getByLabelText(i18next.t('setting:Open plugin in new window'))
    const autoSwitch = within(card).getByLabelText(i18next.t('setting:Enable auto switch'))
    const background = within(card).getByLabelText(
      i18next.t('setting:Keep plugin process running in background (re-enable to apply changes)'),
    )
    expect(windowMode).not.toBeChecked()
    expect(autoSwitch).toBeChecked()
    expect(background).toBeChecked()

    await userEvent.click(windowMode)
    await waitFor(() => expect(getStore('config.poi.plugin.windowmode.windowed-plugin')).toBe(true))

    await userEvent.click(autoSwitch)
    await waitFor(() => expect(getStore('config.poi.autoswitch.windowed-plugin')).toBe(false))

    await userEvent.click(background)
    await waitFor(() =>
      expect(getStore('config.poi.plugin.background.windowed-plugin')).toBe(false),
    )

    const enable = getEnableSwitch(card)
    expect(enable).toBeChecked()
    await userEvent.click(enable)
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
    const enable = getEnableSwitch(card)
    expect(enable).not.toBeChecked()
    await userEvent.click(enable)
    await waitFor(() => expect(disabledToggle).toHaveBeenCalledOnce())

    // A switched-off plugin offers no Reload, which would turn it back on.
    expect(await readMenuItems(card)).not.toContain(i18next.t('setting:Reload'))

    await clickMenuItem(card, i18next.t('setting:plugin-remove-ellipsis'))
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
    const updateButton = within(card).getByRole('button', { name: /2\.1\.0/ })
    expect(updateButton.textContent).toContain(i18next.t('setting:Update'))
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
    expect(canvas.getByText(i18next.t('setting:plugin-status-needs-update'))).toBeVisible()
    // This is a support-floor failure, not an available update.
    expect(within(card).queryByRole('button', { name: i18next.t('setting:Update') })).toBeNull()

    // NEEDUPDATE cannot be switched, so the enable callback must not fire.
    const enable = getEnableSwitch(card)
    expect(enable).toBeDisabled()
    await userEvent.click(enable)
    expect(belowMinimumToggle).not.toHaveBeenCalled()
  },
  render: () => (
    <Stack>
      <PluginItem plugin={belowMinimumPlugin} onEnable={belowMinimumToggle} />
    </Stack>
  ),
} satisfies Story

export const PluginItemNeedRollback = {
  play: async ({ canvasElement }) => {
    reloadRequested.mockClear()
    updateRequested.mockClear()
    const canvas = within(canvasElement)
    const card = getCard(canvasElement, 0)

    expect(canvas.getByText('Legacy Viewer')).toBeVisible()
    expect(canvas.getByText('2.0.0')).toBeVisible()
    expect(canvas.getByText(i18next.t('setting:plugin-status-incompatible'))).toBeVisible()

    const rollback = within(card).getByRole('button', { name: /1\.4\.0/ })
    expect(rollback.textContent).toContain(i18next.t('setting:Install'))
    await userEvent.click(rollback)
    await waitFor(() => expect(updateRequested).toHaveBeenCalledOnce())

    // Reload would enable the plugin and save that, past a switch that refuses to turn it on.
    const items = await readMenuItems(card)
    expect(items).toContain(i18next.t('setting:plugin-remove-ellipsis'))
    expect(items).not.toContain(i18next.t('setting:Reload'))
    expect(reloadRequested).not.toHaveBeenCalled()
  },
  render: () => (
    <Stack>
      <PluginItem plugin={rollbackPlugin} onReload={reloadRequested} onUpdate={updateRequested} />
    </Stack>
  ),
} satisfies Story

export const FilterHighlight = {
  play: async ({ canvasElement }) => {
    const marks = canvasElement.querySelectorAll('mark')
    expect([...marks].map((mark) => mark.textContent)).toEqual(['Helper'])
  },
  render: () => (
    <Stack>
      <PluginItem plugin={enabledPlugin} query="helper" />
    </Stack>
  ),
} satisfies Story
