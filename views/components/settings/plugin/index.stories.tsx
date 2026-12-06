import type { Meta, StoryObj } from '@storybook/react-vite'

import React from 'react'
import { expect, spyOn, userEvent, waitFor, within } from 'storybook/test'
import { styled } from 'styled-components'
import i18next from 'views/env-parts/i18next'
import { runStartupPluginUpdate } from 'views/services/plugin-auto-update'
import pluginManager from 'views/services/plugin-manager'

import { createMockPlugin } from '../../../../.storybook/fixtures/builders'
import { createPresetPortState } from '../../../../.storybook/fixtures/presets'
import { PluginConfig } from './index'

const Frame = styled.div`
  width: 760px;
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
  needRollback: true,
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

const getControlButton = (card: HTMLElement, index: number): HTMLElement => {
  const button = card.querySelectorAll('.plugin-control button')[index]
  expect(button).toBeInstanceOf(HTMLElement)
  if (!(button instanceof HTMLElement)) throw new Error(`control button ${index} was not rendered`)
  return button
}

const meta = {
  component: PluginConfig,
  parameters: {
    a11y: {
      // The manager uses icon-only plugin controls (axe button-name) and an
      // unassociated package-name FormGroup label (axe label). Production
      // markup, left as-is.
      test: 'todo',
    },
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

      const packageInput = canvas.getByPlaceholderText(
        `${i18next.t('setting:Input plugin package name')}...`,
      )
      const installButton = canvas.getByRole('button', { name: i18next.t('setting:Install') })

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
        expect(canvas.getByText(`${i18next.t('setting:Installing')}...`)).toBeVisible(),
      )
      expect(packageInput).toBeDisabled()
      expect(installButton).toBeDisabled()
      expect(installSpy).toHaveBeenCalledWith('poi-plugin-fleet-viewer')

      resolveInstall()
      await waitFor(() =>
        expect(
          canvas.getByText(i18next.t('setting:Plugins are installed successfully')),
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
        expect(canvas.getByText(i18next.t('setting:InstallFailedMsg'))).toBeVisible(),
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
    expect(canvas.getByRole('button', { name: i18next.t('setting:Update all') })).toBeDisabled()
    expect(canvas.getByRole('button', { name: i18next.t('setting:Install all') })).toBeDisabled()
    expect(
      canvas.getByPlaceholderText(`${i18next.t('setting:Input plugin package name')}...`),
    ).toBeVisible()

    const cards = canvasElement.querySelectorAll('.plugin-item')
    expect(cards).toHaveLength(managerPlugins.length)
    expect(canvas.getByText('Sortie Helper')).toBeVisible()
    expect(canvas.getByText('Fleet Viewer')).toBeVisible()
    expect(canvas.getByText('Quest Tracker')).toBeVisible()
    expect(canvas.getByText('Legacy Viewer')).toBeVisible()
    expect(canvas.getAllByText(/Available/)).toHaveLength(2)
    expect(canvas.getByText(/1\.4\.0/)).toBeVisible()

    const disableSpy = spyOn(pluginManager, 'disablePlugin').mockResolvedValue(undefined)
    const enableSpy = spyOn(pluginManager, 'enablePlugin').mockResolvedValue(undefined)

    try {
      await userEvent.click(getControlButton(getCard(canvasElement, 0), 0))
      await waitFor(() => expect(disableSpy).toHaveBeenCalledWith(managerEnabledPlugin))

      await userEvent.click(getControlButton(getCard(canvasElement, 1), 0))
      await waitFor(() => expect(enableSpy).toHaveBeenCalledWith(managerDisabledPlugin))
    } finally {
      enableSpy.mockRestore()
      disableSpy.mockRestore()
    }

    // The Advanced popover is part of the manager's toolbar, not a separate
    // settings sub-panel.
    await userEvent.click(canvas.getByRole('button', { name: i18next.t('setting:Advanced') }))
    await waitFor(() =>
      expect(
        within(document.body).getByText(i18next.t('setting:Open plugin folder')),
      ).toBeVisible(),
    )
    expect(within(document.body).getByText(i18next.t('setting:Search for plugins'))).toBeVisible()
    expect(within(document.body).getByText(i18next.t('setting:Repair plugins'))).toBeVisible()
    await userEvent.keyboard('{Escape}')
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
    const pluginControl = getControlButton(getCard(canvasElement, 0), 0)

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
      expect(checkUpdate.querySelector('.fa-spin')).not.toBeNull()
      expect(pluginControl).toBeDisabled()
    } finally {
      finishCheck()
      await pending
      checkSpy.mockRestore()
    }

    await waitFor(() => expect(checkUpdate).toBeEnabled())
    expect(pluginControl).toBeEnabled()
  },
  render: () => (
    <Frame>
      <PluginConfig />
    </Frame>
  ),
} satisfies Story
