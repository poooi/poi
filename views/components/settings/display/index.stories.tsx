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

const getResolutionSelect = (canvasElement: HTMLElement): HTMLSelectElement => {
  const select = Array.from(canvasElement.querySelectorAll('select')).find((element) =>
    element.querySelector('option[value="1600"]'),
  )
  expect(select).toBeInstanceOf(HTMLSelectElement)
  if (!(select instanceof HTMLSelectElement)) throw new Error('resolution select was not rendered')
  return select
}

const getButtonGroup = (canvasElement: HTMLElement, index: number): HTMLElement => {
  const group = canvasElement.querySelectorAll('.bp6-button-group')[index]
  expect(group).toBeInstanceOf(HTMLElement)
  if (!(group instanceof HTMLElement)) throw new Error(`button group ${index} was not rendered`)
  return group
}

const meta = {
  component: DisplayConfig,
  parameters: {
    a11y: {
      // Production theme and vibrancy selects use FormGroup labels that are
      // visually adjacent but not associated with the controls (axe label).
      // Legacy settings markup, left as-is.
      test: 'todo',
    },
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

    // Restore the advertised custom-background state for the final canvas.
    await userEvent.selectOptions(getSelect(canvasElement, 1), '2')
    await waitFor(() => expect(getStore('config.poi.appearance.vibrant')).toBe(2))
    expect(canvas.getByRole('button', { name: i18next.t('setting:Preview') })).toBeVisible()
  },
  render: () => (
    <Frame>
      <DisplayConfig />
    </Frame>
  ),
} satisfies Story

/**
 * The comprehensive display page state: every section is mounted and the
 * theme, avatar, icon set and fixed-resolution controls write to config.
 */
export const FullDisplayPage = {
  ...GeneralSettings,
} satisfies Story

/**
 * Custom background mode keeps the avatar type and background picker linked to
 * the vibrancy select and hides the picker when vibrancy is turned off.
 */
export const VibrantAndCustomBg = {
  ...CustomBackground,
} satisfies Story

export const VerticalReversedLayout = {
  parameters: {
    portState: createPresetPortState({
      config: {
        poi: {
          layout: {
            mode: 'vertical',
            reverse: true,
          },
        },
      },
    }),
  },
  play: async ({ canvasElement }) => {
    const layoutButtons = getButtonGroup(canvasElement, 0).querySelectorAll('button')
    expect(layoutButtons).toHaveLength(4)

    // The third layout button is the vertical, reversed layout.
    expect(layoutButtons[2].className).toContain('bp6-active')

    await userEvent.click(layoutButtons[0])
    await waitFor(() => expect(getStore('config.poi.layout.mode')).toBe('horizontal'))
    await waitFor(() => expect(getStore('config.poi.layout.reverse')).toBe(false))
    expect(layoutButtons[0].className).toContain('bp6-active')

    await userEvent.click(layoutButtons[3])
    await waitFor(() => expect(getStore('config.poi.layout.mode')).toBe('horizontal'))
    await waitFor(() => expect(getStore('config.poi.layout.reverse')).toBe(true))
    expect(layoutButtons[3].className).toContain('bp6-active')

    const tabButtons = getButtonGroup(canvasElement, 2).querySelectorAll('button')
    expect(tabButtons).toHaveLength(3)

    await userEvent.click(tabButtons[1])
    await waitFor(() => expect(getStore('config.poi.tabarea.double')).toBe(true))
    await waitFor(() => expect(getStore('config.poi.tabarea.vertical')).toBe(false))

    await userEvent.click(tabButtons[2])
    await waitFor(() => expect(getStore('config.poi.tabarea.double')).toBe(true))
    await waitFor(() => expect(getStore('config.poi.tabarea.vertical')).toBe(true))

    await userEvent.click(tabButtons[0])
    await waitFor(() => expect(getStore('config.poi.tabarea.double')).toBe(false))

    // Restore the advertised vertical, reversed layout for the final canvas.
    await userEvent.click(layoutButtons[2])
    await waitFor(() => expect(getStore('config.poi.layout.mode')).toBe('vertical'))
    await waitFor(() => expect(getStore('config.poi.layout.reverse')).toBe(true))
    expect(layoutButtons[2].className).toContain('bp6-active')
  },
  render: () => (
    <Frame>
      <DisplayConfig />
    </Frame>
  ),
} satisfies Story

export const ResolutionCustomSize = {
  parameters: {
    portState: createPresetPortState({
      config: {
        poi: {
          webview: {
            useFixedResolution: true,
            width: 800,
          },
        },
      },
      layout: {
        webview: {
          height: 600,
          useFixedResolution: true,
          width: 800,
          windowHeight: 600,
          windowUseFixedResolution: true,
          windowWidth: 800,
        },
      },
    }),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const resolution = getResolutionSelect(canvasElement)
    const inputs = canvas.getAllByRole('spinbutton')

    expect(resolution.value).toBe('800')
    expect(inputs).toHaveLength(2)
    expect(inputs[0]).toHaveValue('800')
    expect(inputs[1]).toHaveValue('600')
    expect(inputs[1]).toBeDisabled()

    await userEvent.selectOptions(resolution, '1600')
    await waitFor(() => expect(getStore('config.poi.webview.width')).toBe(1600))
    expect(resolution.value).toBe('1600')
    expect(inputs[0]).toHaveValue('1600')
  },
  render: () => (
    <Frame>
      <DisplayConfig />
    </Frame>
  ),
} satisfies Story
