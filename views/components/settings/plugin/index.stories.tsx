import type { Meta, StoryObj } from '@storybook/react-vite'

import React from 'react'
import { expect, spyOn, userEvent, waitFor, within } from 'storybook/test'
import { styled } from 'styled-components'
import i18next from 'views/env-parts/i18next'
import { runStartupPluginUpdate } from 'views/services/plugin-auto-update'
import pluginManager from 'views/services/plugin-manager'

import { createMockPlugin } from '../../../../.storybook/fixtures/builders'
import { createPresetPortState } from '../../../../.storybook/fixtures/presets'
import { pluginRowAnchor } from '../navigation'
import { PluginConfig } from './index'

const Frame = styled.div`
  width: 760px;
`

const NarrowFrame = styled.div`
  width: 360px;
  overflow: hidden;
`

const managerEnabledPlugin = createMockPlugin({
  author: 'poi team',
  displayName: 'Sortie Helper',
  id: 'sortie-helper',
  packageName: 'poi-plugin-sortie-helper',
})

const managerDisabledPlugin = createMockPlugin({
  author: 'poi team',
  displayName: 'Fleet Viewer',
  enabled: false,
  id: 'fleet-viewer',
  packageName: 'poi-plugin-fleet-viewer',
})

const managerOutdatedPlugin = createMockPlugin({
  author: 'poi team',
  displayName: 'Quest Tracker',
  id: 'quest-tracker',
  isOutdated: true,
  latestVersion: '2.1.0',
  packageName: 'poi-plugin-quest-tracker',
  version: '2.0.0',
})

const managerRollbackPlugin = createMockPlugin({
  author: 'poi team',
  displayName: 'Legacy Viewer',
  id: 'legacy-viewer',
  isOutdated: true,
  latestVersion: '1.4.0',
  state: 'incompatible',
  packageName: 'poi-plugin-legacy-viewer',
  version: '2.0.0',
})

const managerPlugins = [
  managerEnabledPlugin,
  managerDisabledPlugin,
  managerOutdatedPlugin,
  managerRollbackPlugin,
]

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

const installedNames = (canvasElement: HTMLElement) =>
  [...canvasElement.querySelectorAll('.plugin-list .plugin-name')].map((el) => el.textContent)

const meta = {
  component: PluginConfig,
  parameters: {
    layout: 'centered',
    portState: createPresetPortState(),
  },
  title: 'Settings/Plugin',
} satisfies Meta<typeof PluginConfig>

export default meta

type Story = StoryObj<typeof meta>

export const NameInputInstallStates = {
  parameters: {
    portState: createPresetPortState({
      plugins: [],
    }),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const installSpy = spyOn(pluginManager, 'installPlugin')

    try {
      let resolveInstall!: () => void
      installSpy.mockImplementationOnce(
        () =>
          new Promise<void>((resolve) => {
            resolveInstall = resolve
          }),
      )

      // The install form opens from the toolbar's Add button.
      await userEvent.click(canvas.getByRole('button', { name: i18next.t('setting:plugin-add') }))
      const panel = within(document.body)
      await panel.findByPlaceholderText(`${i18next.t('setting:Input plugin package name')}...`)

      const packageInput = panel.getByPlaceholderText(
        `${i18next.t('setting:Input plugin package name')}...`,
      )
      const installButton = panel.getByRole('button', { name: i18next.t('setting:Install') })

      // Idle: the empty package name does not enable Install.
      expect(packageInput).toBeEnabled()
      expect(installButton).toBeDisabled()
      expect(installSpy).not.toHaveBeenCalled()

      await userEvent.type(packageInput, 'poi-plugin-fleet-viewer')
      expect(packageInput).toHaveValue('poi-plugin-fleet-viewer')
      await waitFor(() => expect(installButton).toBeEnabled())
      expect(installSpy).not.toHaveBeenCalled()

      // Installing: the parent disables both the input and the button while the
      // package manager call is in flight.
      await userEvent.click(installButton)
      await waitFor(() =>
        expect(panel.getByText(`${i18next.t('setting:Installing')}...`)).toBeVisible(),
      )
      expect(packageInput).toBeDisabled()
      expect(installButton).toBeDisabled()
      expect(installSpy).toHaveBeenCalledWith('poi-plugin-fleet-viewer')

      resolveInstall()
      await waitFor(() =>
        expect(
          panel.getByText(i18next.t('setting:Plugins are installed successfully')),
        ).toBeVisible(),
      )
      expect(packageInput).toBeEnabled()

      // Error: a rejected install returns the form to idle and shows the
      // production failure callout.
      installSpy.mockImplementationOnce(async () => {
        throw new Error('registry offline')
      })
      await userEvent.clear(packageInput)
      await userEvent.type(packageInput, 'poi-plugin-broken-registry')
      await userEvent.click(installButton)
      await waitFor(() =>
        expect(panel.getByText(i18next.t('setting:InstallFailedMsg'))).toBeVisible(),
      )
      expect(installSpy).toHaveBeenLastCalledWith('poi-plugin-broken-registry')
      await waitFor(() => expect(packageInput).toBeEnabled())
    } finally {
      installSpy.mockRestore()
    }
  },
  render: () => (
    <Frame>
      <PluginConfig />
    </Frame>
  ),
} satisfies Story

export const FullPluginManagerPage = {
  parameters: {
    portState: createPresetPortState({
      plugins: managerPlugins,
    }),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    expect(canvas.getByRole('button', { name: i18next.t('setting:Check Update') })).toBeEnabled()
    expect(
      canvas.getByRole('searchbox', { name: i18next.t('setting:plugin-filter-placeholder') }),
    ).toBeVisible()
    // Adding a plugin and the plugin options open from the toolbar, above the list.
    expect(canvas.getByRole('button', { name: i18next.t('setting:plugin-add') })).toBeVisible()
    expect(canvas.getByRole('button', { name: i18next.t('setting:Plugin options') })).toBeVisible()
    expect(canvasElement.querySelector('.install-plugin-by-name')).toBeNull()

    // Two plugins have a newer version, so the banner offers Update all.
    expect(
      canvas.getByText(i18next.t('setting:plugin-updates-available', { count: 2 })),
    ).toBeVisible()
    expect(canvas.getByRole('button', { name: i18next.t('setting:Update all') })).toBeVisible()

    expect(installedNames(canvasElement)).toEqual([
      'Sortie Helper',
      'Fleet Viewer',
      'Quest Tracker',
      'Legacy Viewer',
    ])

    // Rows carry an id so other views can open this page scrolled to a plugin,
    // as the search panel does for poi-plugin-translator.
    expect(document.getElementById(pluginRowAnchor('poi-plugin-sortie-helper'))).toBe(
      getCard(canvasElement, 0),
    )

    const disableSpy = spyOn(pluginManager, 'disablePlugin').mockResolvedValue(undefined)
    const enableSpy = spyOn(pluginManager, 'enablePlugin').mockResolvedValue(undefined)

    try {
      await userEvent.click(getEnableSwitch(getCard(canvasElement, 0)))
      await waitFor(() => expect(disableSpy).toHaveBeenCalledWith(managerEnabledPlugin))

      await userEvent.click(getEnableSwitch(getCard(canvasElement, 1)))
      await waitFor(() => expect(enableSpy).toHaveBeenCalledWith(managerDisabledPlugin))
    } finally {
      enableSpy.mockRestore()
      disableSpy.mockRestore()
    }

    // The tools menu beside the filter holds the folder, npm search and repair actions.
    await userEvent.click(canvas.getByRole('button', { name: i18next.t('setting:plugin-tools') }))
    const menu = within(document.body)
    // the popover fades in, so wait until it is fully shown
    await waitFor(() =>
      expect(
        menu.getByRole('menuitem', { name: i18next.t('setting:Open plugin folder') }),
      ).toBeVisible(),
    )
    expect(
      menu.getByRole('menuitem', { name: i18next.t('setting:Search for plugins') }),
    ).toBeVisible()
    expect(
      menu.getByRole('menuitem', { name: i18next.t('setting:plugin-repair-ellipsis') }),
    ).toBeVisible()
    await userEvent.keyboard('{Escape}')
  },
  render: () => (
    <Frame>
      <PluginConfig />
    </Frame>
  ),
} satisfies Story

/** The filter box and status chips narrow the installed list. */
export const FilterInstalledPlugins = {
  parameters: {
    portState: createPresetPortState({
      plugins: managerPlugins,
    }),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const filterBox = canvas.getByRole('searchbox', {
      name: i18next.t('setting:plugin-filter-placeholder'),
    })
    const chip = (key: string) =>
      canvas.getByRole('button', { name: new RegExp(`^${i18next.t(`setting:${key}`)}`) })

    // Status chips count every installed plugin.
    expect(chip('plugin-filter-all')).toHaveTextContent('4')
    expect(chip('plugin-filter-enabled')).toHaveTextContent('2')
    expect(chip('plugin-filter-disabled')).toHaveTextContent('1')
    expect(chip('plugin-filter-updates')).toHaveTextContent('2')
    expect(chip('plugin-filter-problems')).toHaveTextContent('1')

    // Name, package and author all match, ignoring case.
    await userEvent.type(filterBox, 'QUEST')
    await waitFor(() => expect(installedNames(canvasElement)).toEqual(['Quest Tracker']))
    expect(canvasElement.querySelector('.plugin-list mark')?.textContent).toBe('Quest')

    await userEvent.clear(filterBox)
    await userEvent.type(filterBox, 'fleet-viewer')
    await waitFor(() => expect(installedNames(canvasElement)).toEqual(['Fleet Viewer']))

    // A query that matches nothing offers npm search and a way back.
    await userEvent.clear(filterBox)
    await userEvent.type(filterBox, 'no such plugin')
    await waitFor(() =>
      expect(
        canvas.getByText(i18next.t('setting:plugin-no-match', { query: 'no such plugin' })),
      ).toBeVisible(),
    )
    expect(
      canvas.getByRole('button', {
        name: i18next.t('setting:plugin-search-npm-for', { query: 'no such plugin' }),
      }),
    ).toBeVisible()
    await userEvent.click(
      canvas.getByRole('button', { name: i18next.t('setting:plugin-clear-filter') }),
    )
    await waitFor(() => expect(installedNames(canvasElement)).toHaveLength(4))
    expect(filterBox).toHaveValue('')

    // Chips filter by status; the problem plugin is the one that needs a rollback.
    await userEvent.click(chip('plugin-filter-problems'))
    await waitFor(() => expect(installedNames(canvasElement)).toEqual(['Legacy Viewer']))
    expect(chip('plugin-filter-problems')).toHaveAttribute('aria-pressed', 'true')

    await userEvent.click(chip('plugin-filter-updates'))
    await waitFor(() =>
      expect(installedNames(canvasElement)).toEqual(['Quest Tracker', 'Legacy Viewer']),
    )

    await userEvent.click(chip('plugin-filter-all'))
    await waitFor(() => expect(installedNames(canvasElement)).toHaveLength(4))
  },
  render: () => (
    <Frame>
      <PluginConfig />
    </Frame>
  ),
} satisfies Story

/** Opening Plugins while the startup update is still running disables its actions. */
export const StartupUpdateInFlight = {
  parameters: {
    portState: createPresetPortState({
      plugins: managerPlugins,
    }),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const checkUpdate = canvas.getByRole('button', { name: i18next.t('setting:Check Update') })
    const pluginControl = getEnableSwitch(getCard(canvasElement, 0))

    const checkSpy = spyOn(pluginManager, 'getOutdatedPlugins')
    let finishCheck!: () => void
    checkSpy.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          finishCheck = resolve
        }),
    )

    const pending = runStartupPluginUpdate()
    try {
      await waitFor(() => expect(checkUpdate).toBeDisabled())
      expect(checkUpdate.querySelector('.bp6-spinner')).not.toBeNull()
      expect(canvas.getByText(i18next.t('setting:plugin-startup-updating'))).toBeVisible()
      expect(pluginControl).toBeDisabled()
    } finally {
      finishCheck()
      await pending
      checkSpy.mockRestore()
    }

    await waitFor(() => expect(checkUpdate).toBeEnabled())
    expect(pluginControl).toBeEnabled()
    expect(canvas.queryByText(i18next.t('setting:plugin-startup-updating'))).toBeNull()
  },
  render: () => (
    <Frame>
      <PluginConfig />
    </Frame>
  ),
} satisfies Story

/** The page in the narrowest settings panel poi allows. */
export const NarrowPanel = {
  parameters: {
    portState: createPresetPortState({
      plugins: managerPlugins,
    }),
  },
  play: async ({ canvasElement }) => {
    const frame = canvasElement.querySelector('[data-testid="narrow-frame"]')
    if (!(frame instanceof HTMLElement)) throw new Error('frame was not rendered')
    // Nothing may push the page wider than the panel.
    await waitFor(() => expect(frame.scrollWidth).toBeLessThanOrEqual(frame.clientWidth))
    const label = canvasElement.querySelector('.plugin-toolbar-label')
    expect(label instanceof HTMLElement && getComputedStyle(label).display).toBe('none')
  },
  render: () => (
    <NarrowFrame data-testid="narrow-frame">
      <PluginConfig />
    </NarrowFrame>
  ),
} satisfies Story
