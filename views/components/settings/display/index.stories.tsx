import type { Meta, StoryObj } from '@storybook/react-vite'

import React from 'react'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import { styled } from 'styled-components'
import { getStore } from 'views/create-store'
import i18next from 'views/env-parts/i18next'

import { createPresetPortState } from '../../../../.storybook/fixtures/presets'
import { DisplayConfig } from './index'

const Frame = styled.div`
  width: 820px;
`

const getSelect = (canvasElement: HTMLElement, index: number): HTMLSelectElement => {
  const select = canvasElement.querySelectorAll('select')[index]
  expect(select).toBeInstanceOf(HTMLSelectElement)
  if (!(select instanceof HTMLSelectElement)) throw new Error(`select ${index} was not rendered`)
  return select
}

const meta = {
  component: DisplayConfig,
  parameters: {
    layout: 'centered',
    portState: createPresetPortState({
      config: {
        poi: {
          appearance: {
            avatar: false,
            theme: 'dark',
            vibrant: 0,
          },
          webview: {
            useFixedResolution: true,
            width: 1200,
          },
        },
      },
      layout: {
        webview: {
          height: 720,
          useFixedResolution: true,
          width: 1200,
          windowHeight: 720,
          windowUseFixedResolution: true,
          windowWidth: 1200,
        },
      },
    }),
  },
  title: 'Settings/Display',
} satisfies Meta<typeof DisplayConfig>

export default meta

type Story = StoryObj<typeof meta>

export const GeneralSettings = {
  parameters: {
    a11y: {
      // Production theme and vibrancy selects use FormGroup labels that are
      // visually adjacent but not associated with the controls (axe label).
      // Legacy settings markup, left as-is.
      test: 'todo',
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    await userEvent.selectOptions(getSelect(canvasElement, 0), 'light')
    await waitFor(() => expect(getStore('config.poi.appearance.theme')).toBe('light'))
    expect(getSelect(canvasElement, 0).value).toBe('light')

    const avatarSwitch = canvas.getByRole('checkbox', {
      name: i18next.t('setting:Show shipgirl avatar'),
    })
    expect(avatarSwitch).not.toBeChecked()
    await userEvent.click(avatarSwitch)
    await waitFor(() => expect(getStore('config.poi.appearance.avatar')).toBe(true))
    expect(canvas.getByText(i18next.t('setting:AvatarBackground'))).toBeVisible()

    const iconRadio = canvas.getAllByRole('radio', {
      name: i18next.t('setting:Simplified icons'),
    })[0]
    await userEvent.click(iconRadio)
    await waitFor(() => expect(getStore('config.poi.appearance.equipmentIcons')).toBe('classic'))

    const resolutionSwitch = canvas.getByRole('checkbox', {
      name: i18next.t('setting:Use fixed resolution for game area'),
    })
    expect(resolutionSwitch).toBeChecked()
    await userEvent.click(resolutionSwitch)
    await waitFor(() => expect(getStore('config.poi.webview.useFixedResolution')).toBe(false))
  },
  render: () => (
    <Frame>
      <DisplayConfig />
    </Frame>
  ),
} satisfies Story

export const CustomBackground = {
  parameters: {
    a11y: {
      // Same unassociated theme/vibrancy selects as GeneralSettings.
      test: 'todo',
    },
    portState: createPresetPortState({
      config: {
        poi: {
          appearance: {
            avatar: true,
            avatarType: 'rarity',
            background: 'assets/img/header.png',
            theme: 'dark',
            vibrant: 2,
          },
          webview: {
            useFixedResolution: true,
            width: 1200,
          },
        },
      },
      layout: {
        webview: {
          height: 720,
          useFixedResolution: true,
          width: 1200,
          windowHeight: 720,
          windowUseFixedResolution: true,
          windowWidth: 1200,
        },
      },
    }),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    expect(canvas.queryByText(i18next.t('setting:No background image selected'))).toBeNull()
    expect(canvas.getByRole('button', { name: i18next.t('setting:Preview') })).toBeVisible()
    expect(canvas.getByText(i18next.t('setting:AvatarBackground'))).toBeVisible()

    // The avatar type select is the third one: theme, vibrancy, avatar type.
    const avatarType = getSelect(canvasElement, 2)
    await userEvent.selectOptions(avatarType, 'tag')
    await waitFor(() => expect(getStore('config.poi.appearance.avatarType')).toBe('tag'))
    expect(avatarType.value).toBe('tag')

    // Leaving custom background mode hides the background picker again.
    await userEvent.selectOptions(getSelect(canvasElement, 1), '0')
    await waitFor(() => expect(getStore('config.poi.appearance.vibrant')).toBe(0))
    expect(canvas.queryByRole('button', { name: i18next.t('setting:Preview') })).toBeNull()
  },
  render: () => (
    <Frame>
      <DisplayConfig />
    </Frame>
  ),
} satisfies Story
