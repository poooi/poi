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

const getLabelledSelect = (canvasElement: HTMLElement, label: string): HTMLSelectElement => {
  const select = within(canvasElement).getByLabelText(label)
  expect(select).toBeInstanceOf(HTMLSelectElement)
  if (!(select instanceof HTMLSelectElement)) throw new Error(`${label} select was not rendered`)
  return select
}

const tile = (canvasElement: HTMLElement, key: string) =>
  within(canvasElement).getByRole('button', { name: i18next.t(`setting:${key}`) })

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
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    await userEvent.selectOptions(getSelect(canvasElement, 0), 'light')
    await waitFor(() => expect(getStore('config.poi.appearance.theme')).toBe('light'))
    expect(getSelect(canvasElement, 0).value).toBe('light')

    const avatarSwitch = canvas.getByRole('checkbox', {
      name: i18next.t('setting:Show shipgirl avatar'),
    })
    expect(avatarSwitch).not.toBeChecked()
    // The portrait background select stays visible but only applies with portraits on.
    const avatarType = getLabelledSelect(canvasElement, i18next.t('setting:AvatarBackground'))
    expect(avatarType).toBeDisabled()
    await userEvent.click(avatarSwitch)
    await waitFor(() => expect(getStore('config.poi.appearance.avatar')).toBe(true))
    expect(avatarType).toBeEnabled()

    await userEvent.selectOptions(
      getLabelledSelect(canvasElement, i18next.t('setting:Equipment icons')),
      'classic',
    )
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
    const avatarType = getLabelledSelect(canvasElement, i18next.t('setting:AvatarBackground'))
    expect(avatarType).toBeEnabled()
    await userEvent.selectOptions(avatarType, 'tag')
    await waitFor(() => expect(getStore('config.poi.appearance.avatarType')).toBe('tag'))
    expect(avatarType.value).toBe('tag')

    // Leaving custom background mode hides the background picker again.
    const background = getLabelledSelect(canvasElement, i18next.t('setting:Background'))
    await userEvent.selectOptions(background, '0')
    await waitFor(() => expect(getStore('config.poi.appearance.vibrant')).toBe(0))
    expect(canvas.queryByRole('button', { name: i18next.t('setting:Preview') })).toBeNull()

    // Restore the advertised custom-background state for the final canvas.
    await userEvent.selectOptions(background, '2')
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
 * The comprehensive display page state: layout, appearance, panels, icons and
 * resolution sections are mounted and their controls write to config.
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
    const pressed = (key: string) => tile(canvasElement, key).getAttribute('aria-pressed')

    expect(pressed('Game at the bottom')).toBe('true')
    expect(pressed('Docked')).toBe('true')

    await userEvent.click(tile(canvasElement, 'Game on the left'))
    await waitFor(() => expect(getStore('config.poi.layout.mode')).toBe('horizontal'))
    await waitFor(() => expect(getStore('config.poi.layout.reverse')).toBe(false))
    expect(pressed('Game on the left')).toBe('true')

    await userEvent.click(tile(canvasElement, 'Game on the right'))
    await waitFor(() => expect(getStore('config.poi.layout.reverse')).toBe(true))
    expect(pressed('Game on the right')).toBe('true')

    // Overlay mode is not a game position, so no position tile stays pressed.
    await userEvent.click(tile(canvasElement, 'Overlay panel'))
    await waitFor(() => expect(getStore('config.poi.layout.overlay')).toBe(true))
    expect(pressed('Game on the right')).toBe('false')
    await userEvent.click(tile(canvasElement, 'Overlay panel'))
    expect(getStore('config.poi.layout.overlay')).toBe(true)
    await userEvent.click(tile(canvasElement, 'Docked'))
    await waitFor(() => expect(getStore('config.poi.layout.overlay')).toBe(false))

    await userEvent.click(tile(canvasElement, 'Side by side'))
    await waitFor(() => expect(getStore('config.poi.tabarea.double')).toBe(true))
    await waitFor(() => expect(getStore('config.poi.tabarea.vertical')).toBe(false))

    await userEvent.click(tile(canvasElement, 'Stacked'))
    await waitFor(() => expect(getStore('config.poi.tabarea.vertical')).toBe(true))

    await userEvent.click(tile(canvasElement, 'Single'))
    await waitFor(() => expect(getStore('config.poi.tabarea.double')).toBe(false))

    // Restore the advertised vertical, reversed layout for the final canvas.
    await userEvent.click(tile(canvasElement, 'Game at the bottom'))
    await waitFor(() => expect(getStore('config.poi.layout.mode')).toBe('vertical'))
    await waitFor(() => expect(getStore('config.poi.layout.reverse')).toBe(true))
    expect(pressed('Game at the bottom')).toBe('true')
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
