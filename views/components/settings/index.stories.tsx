import type { Meta, StoryObj } from '@storybook/react-vite'

import React from 'react'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import { styled } from 'styled-components'
import { getStore } from 'views/create-store'
import i18next from 'views/env-parts/i18next'
import { renderWelcomeContent } from 'views/services/welcome-content'

import { createPresetPortState } from '../../../.storybook/fixtures/presets'
import { reactClass as SettingsComponent } from './index'
import { settingRowAnchor } from './navigation'

const PanelFrame = styled.div<{ $width: number; $height: number }>`
  width: ${({ $width }) => `${$width}px`};
  height: ${({ $height }) => `${$height}px`};
  padding: 8px;
  box-sizing: border-box;
  border: 1px solid rgb(128 128 128 / 0.25);
`

const meta = {
  component: SettingsComponent,
  parameters: {
    layout: 'centered',
    portState: createPresetPortState({
      config: {
        poi: {
          misc: {
            dmmcookie: true,
          },
          notify: {
            volume: 0.5,
          },
        },
        proxy: {
          use: 'http',
          http: {
            host: '127.0.0.1',
            port: 8080,
          },
        },
      },
    }),
  },
  title: 'Settings/Shell',
} satisfies Meta<typeof SettingsComponent>

export default meta

type Story = StoryObj<typeof meta>

export const SearchAndJumpAcrossTabs = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const searchInput = canvas.getByRole('searchbox', {
      name: i18next.t('setting:settings-search-placeholder'),
    })

    // Type a config key owned by the unvisited Advanced tab
    await userEvent.type(searchInput, 'poi.misc.dmmcookie')
    const result = await canvas.findByRole('button', {
      name: new RegExp(i18next.t('setting:Editing DMM Cookie Region Flag')),
    })
    await userEvent.click(result)

    // Switches to Advanced tab and highlights the target row
    await waitFor(() => {
      const targetRow = document.getElementById(settingRowAnchor('poi.misc.dmmcookie'))
      expect(targetRow).toBeInTheDocument()
      expect(targetRow?.dataset.settingsHighlight).toBe('true')
    })
  },
  render: () => (
    <PanelFrame $width={640} $height={560}>
      <SettingsComponent />
    </PanelFrame>
  ),
} satisfies Story

export const ModifiedOnlyFilter = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const modifiedToggle = canvas.getByRole('button', {
      name: new RegExp(i18next.t('setting:settings-modified-only')),
    })
    await userEvent.click(modifiedToggle)

    await waitFor(() => {
      expect(canvas.getByText('poi.misc.dmmcookie')).toBeVisible()
      expect(canvas.getByText('proxy.use')).toBeVisible()
      expect(canvas.getByText('poi.notify.volume')).toBeVisible()
    })

    const searchInput = canvas.getByRole('searchbox', {
      name: i18next.t('setting:settings-search-placeholder'),
    })
    await userEvent.type(searchInput, 'proxy')
    await waitFor(() => {
      expect(canvas.getByRole('button', { name: /proxy\.use/ })).toBeVisible()
      expect(canvas.queryByText('poi.misc.dmmcookie')).not.toBeInTheDocument()
    })
  },
  render: () => (
    <PanelFrame $width={640} $height={560}>
      <SettingsComponent />
    </PanelFrame>
  ),
} satisfies Story

export const Narrow360pxLayout = {
  render: () => (
    <PanelFrame $width={360} $height={560}>
      <SettingsComponent />
    </PanelFrame>
  ),
} satisfies Story

export const SideRailLayout = {
  render: () => (
    <PanelFrame $width={780} $height={480}>
      <SettingsComponent />
    </PanelFrame>
  ),
} satisfies Story

export const WelcomeQuickSettingsCookieToggle = {
  parameters: {
    portState: createPresetPortState({
      config: {
        poi: {
          misc: {
            dmmcookie: false,
          },
        },
      },
    }),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(canvas.getByRole('tab', { name: i18next.t('others:Quick settings') }))

    const cookieToggle = await canvas.findByRole('checkbox', {
      name: i18next.t('setting:Editing DMM Cookie Region Flag'),
    })
    expect(cookieToggle).not.toBeChecked()
    await userEvent.click(cookieToggle)
    await waitFor(() => expect(getStore('config.poi.misc.dmmcookie')).toBe(true))
  },
  render: () => (
    <PanelFrame $width={640} $height={560}>
      {renderWelcomeContent()}
    </PanelFrame>
  ),
} satisfies Story
