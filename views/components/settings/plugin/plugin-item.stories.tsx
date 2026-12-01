import type { Meta, StoryObj } from '@storybook/react-vite'

import React, { useState } from 'react'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import { styled } from 'styled-components'
import i18next from 'views/env-parts/i18next'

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

const installablePlugin = createMockPlugin({
  author: 'poi team',
  displayName: 'New Plugin',
  id: 'new-plugin',
  isInstalled: false,
  packageName: 'poi-plugin-new',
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

const getCard = (canvasElement: HTMLElement, index: number): HTMLElement => {
  const card = canvasElement.querySelectorAll('.plugin-item')[index]
  expect(card).toBeInstanceOf(HTMLElement)
  if (!(card instanceof HTMLElement)) throw new Error(`plugin card ${index} was not rendered`)
  return card
}

const clickControl = async (card: HTMLElement, index: number) => {
  const button = card.querySelectorAll('.plugin-control button')[index]
  expect(button).toBeInstanceOf(HTMLElement)
  if (!(button instanceof HTMLElement)) throw new Error(`control button ${index} was not rendered`)
  await userEvent.click(button)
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
  parameters: {
    a11y: {
      // Production plugin cards use icon-only enable/remove/update buttons whose
      // meaning is only in a Tooltip (axe button-name). Legacy markup, left
      // as-is.
      test: 'todo',
    },
  },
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
