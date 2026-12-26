import type { Meta, StoryObj } from '@storybook/react-vite'

import React from 'react'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import { styled } from 'styled-components'
import i18next from 'views/env-parts/i18next'

import { createPresetPortState } from '../../../.storybook/fixtures/presets'
import { reactClass as SettingsComponent } from './index'

const Frame = styled.div<{ $w: number; $h: number }>`
  width: ${({ $w }) => $w}px;
  height: ${({ $h }) => $h}px;
  max-width: 100%;
  border: 1px solid rgb(128 128 128 / 0.35);
  border-radius: 4px;
  overflow: hidden;
`

const meta = {
  component: SettingsComponent,
  parameters: {
    layout: 'centered',
    portState: createPresetPortState(),
  },
  title: 'Settings/Shell',
} satisfies Meta<typeof SettingsComponent>

export default meta

type Story = StoryObj<typeof meta>

export const NarrowSearchAndJump = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const searchInput = canvas.getByRole('searchbox', {
      name: i18next.t('setting:Search settings'),
    })
    await userEvent.type(searchInput, 'proxy port')
    const portLabel = i18next.t('setting:Proxy server port')
    const option = await canvas.findByRole('option', {
      name: new RegExp(`${portLabel}.*HTTP`, 'i'),
    })
    expect(option).toBeVisible()
    await userEvent.click(option)

    await waitFor(() =>
      expect(canvasElement.querySelector('.poi-settings-return-strip')).toBeVisible(),
    )
    expect(
      canvas.getByRole('button', { name: new RegExp(i18next.t('setting:Back to results')) }),
    ).toBeVisible()

    // Step to the next result (SOCKS5 Port) via the compact return-strip stepper.
    const nextButton = canvas.getByRole('button', { name: i18next.t('setting:Next result') })
    await userEvent.click(nextButton)
    await waitFor(() => {
      const banner = canvasElement.querySelector('.poi-blocker-banner-text')
      expect(banner).toBeVisible()
      expect(banner?.textContent).toMatch(/SOCKS5/i)
    })

    // Focusing the search input again reopens the results list seamlessly.
    await userEvent.click(searchInput)
    await waitFor(() => expect(canvas.getByRole('listbox')).toBeVisible())

    // Escape closes the narrow results list while keeping focus; clicking again reopens it.
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(canvas.queryByRole('listbox')).toBeNull())
    expect(searchInput).toHaveFocus()
    await userEvent.click(searchInput)
    await waitFor(() => expect(canvas.getByRole('listbox')).toBeVisible())
  },
  render: () => (
    <Frame $w={360} $h={640}>
      <SettingsComponent />
    </Frame>
  ),
} satisfies Story

export const WideMasterDetailAndBlocker = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const searchInput = canvas.getByRole('searchbox', {
      name: i18next.t('setting:Search settings'),
    })
    await userEvent.type(searchInput, 'port')

    // Side-by-side Master-Detail: results listbox stays visible beside the live tab panel.
    const mcpPort = await canvas.findByRole('option', { name: /MCP server/i })
    expect(mcpPort).toBeVisible()
    await userEvent.click(mcpPort)

    await waitFor(() =>
      expect(canvasElement.querySelector('.poi-settings-blocker-banner')).toBeVisible(),
    )
    expect(canvas.getByRole('listbox')).toBeVisible()

    // Unlocking the prerequisite automatically dismisses the banner and jumps to MCP Port.
    const enableMcp = canvas.getByRole('checkbox', {
      name: i18next.t('setting:Enable MCP server'),
    })
    await userEvent.click(enableMcp)
    await waitFor(() =>
      expect(canvasElement.querySelector('.poi-settings-blocker-banner')).toBeNull(),
    )
    await waitFor(() =>
      expect(canvasElement.querySelector('#setting-entry-advanced\\.mcp-port')).toBeVisible(),
    )
  },
  render: () => (
    <Frame $w={960} $h={480}>
      <SettingsComponent />
    </Frame>
  ),
} satisfies Story

export const TallWideMasterDetail = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const searchInput = canvas.getByRole('searchbox', {
      name: i18next.t('setting:Search settings'),
    })
    await userEvent.click(searchInput)
    await userEvent.type(searchInput, 'proxy port')

    // Search input stays mounted and focused across the transition into Master-Detail.
    expect(searchInput).toHaveFocus()
    expect(await canvas.findByRole('listbox')).toBeVisible()
    expect(
      await canvas.findAllByRole('option', {
        name: new RegExp(i18next.t('setting:Proxy server port'), 'i'),
      }),
    ).toHaveLength(2)
  },
  render: () => (
    <Frame $w={960} $h={720}>
      <SettingsComponent />
    </Frame>
  ),
} satisfies Story
