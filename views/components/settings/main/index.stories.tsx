import type { Meta, StoryObj } from '@storybook/react-vite'

import React from 'react'
import { expect, fireEvent, userEvent, waitFor, within } from 'storybook/test'
import { styled } from 'styled-components'
import { getStore } from 'views/create-store'
import i18next from 'views/env-parts/i18next'

import { createPresetPortState } from '../../../../.storybook/fixtures/presets'
import { AdvancedConfig } from './advanced-config'
import { LimitFps } from './advanced-config/limit-fps'
import { PoiConfig } from './index'

const Frame = styled.div`
  width: 820px;
`

const getSelect = (canvasElement: HTMLElement, index: number): HTMLSelectElement => {
  const select = canvasElement.querySelectorAll('select')[index]
  expect(select).toBeInstanceOf(HTMLSelectElement)
  if (!(select instanceof HTMLSelectElement)) throw new Error(`select ${index} was not rendered`)
  return select
}

/** mousetrap reads the legacy keyCode/which pair while recording shortcuts. */
const pressKey = (key: string, keyCode: number) => {
  const event = new KeyboardEvent('keydown', { bubbles: true, key })
  Object.defineProperty(event, 'keyCode', { value: keyCode })
  Object.defineProperty(event, 'which', { value: keyCode })
  document.dispatchEvent(event)
}

const meta = {
  component: PoiConfig,
  parameters: {
    a11y: {
      // Production settings forms use FormGroup labels that are adjacent to,
      // not associated with, their inputs, and shortcut/action buttons are
      // icon-only (axe label / button-name). Legacy settings markup, left as-is.
      test: 'todo',
    },
    layout: 'centered',
    portState: createPresetPortState({
      config: {
        poi: {
          misc: {
            language: 'en-US',
            screenshot: {
              format: 'png',
              usecanvas: false,
            },
          },
        },
      },
    }),
  },
  title: 'Settings/Main',
} satisfies Meta<typeof PoiConfig>

export default meta

type Story = StoryObj<typeof meta>

export const SettingsPage = {
  parameters: {
    a11y: {
      // Production settings forms use FormGroup labels that are adjacent to,
      // not associated with, their inputs, and shortcut/action buttons are
      // icon-only (axe label / button-name). Legacy settings markup, left as-is.
      test: 'todo',
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    // Language options come from the real LOCALES list.
    const language = getSelect(canvasElement, 0)
    expect(language.value).toBe('en-US')
    for (const locale of window.LOCALES) {
      expect(within(language).getByRole('option', { name: locale.lng })).toBeInstanceOf(
        HTMLOptionElement,
      )
    }

    // Screenshot format and canvas capture.
    await userEvent.click(canvas.getByRole('radio', { name: 'JPEG' }))
    await waitFor(() => expect(getStore('config.poi.misc.screenshot.format')).toBe('jpg'))

    const canvasCapture = canvas.getByRole('checkbox', {
      name: i18next.t('setting:Capture screenshot using canvas directly'),
    })
    expect(canvasCapture).not.toBeChecked()
    await userEvent.click(canvasCapture)
    await waitFor(() => expect(getStore('config.poi.misc.screenshot.usecanvas')).toBe(true))

    // Accessibility colour filter select.
    const colourFilter = getSelect(canvasElement, 1)
    await userEvent.selectOptions(colourFilter, 'deuteranopia')
    await waitFor(() =>
      expect(getStore('config.poi.appearance.colorblindFilter')).toBe('deuteranopia'),
    )

    // Advanced toggles and clearing the search shortcut.
    const hardwareAcceleration = canvas.getByRole('checkbox', {
      name: i18next.t('setting:Disable Hardware Acceleration'),
    })
    expect(hardwareAcceleration).not.toBeChecked()
    await userEvent.click(hardwareAcceleration)
    await waitFor(() => expect(getStore('config.poi.misc.disablehwaccel')).toBe(true))

    const searchShortcut = canvas.getByRole('button', { name: i18next.t('setting:Remove') })
    await userEvent.click(searchShortcut)
    await waitFor(() => expect(getStore('config.poi.shortcut.search')).toBe(''))
    expect(canvas.getAllByText(i18next.t('setting:Key not set')).length).toBeGreaterThanOrEqual(2)

    // The embedded browser bar reads the configured homepage.
    const address = canvas.getByPlaceholderText(i18next.t('setting:Input address'))
    expect(address).toHaveProperty('value', 'https://play.games.dmm.com/game/kancolle')
  },
  render: () => (
    <Frame>
      <PoiConfig />
    </Frame>
  ),
} satisfies Story

export const CustomizedSettings = {
  parameters: {
    a11y: {
      // Same form-label and icon-only button issues as SettingsPage.
      test: 'todo',
    },
    portState: createPresetPortState({
      config: {
        poi: {
          appearance: {
            colorblindFilter: 'protanopia',
          },
          misc: {
            disablehwaccel: true,
            language: 'ja-JP',
            screenshot: {
              format: 'jpg',
              usecanvas: true,
            },
          },
        },
      },
    }),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    expect(getSelect(canvasElement, 0).value).toBe('ja-JP')
    expect(getSelect(canvasElement, 1).value).toBe('protanopia')
    expect(canvas.getByRole('radio', { name: 'JPEG' })).toBeChecked()
    expect(
      canvas.getByRole('checkbox', {
        name: i18next.t('setting:Capture screenshot using canvas directly'),
      }),
    ).toBeChecked()
    expect(
      canvas.getByRole('checkbox', {
        name: i18next.t('setting:Disable Hardware Acceleration'),
      }),
    ).toBeChecked()
  },
  render: () => (
    <Frame>
      <PoiConfig />
    </Frame>
  ),
} satisfies Story

/**
 * The comprehensive Common settings page state: browser, language, storage,
 * screenshot, plugin, accessibility and advanced sections all stay mounted.
 */
export const FullMainSettingsPage = {
  ...SettingsPage,
} satisfies Story

export const LanguageSelector = {
  play: async ({ canvasElement }) => {
    const language = getSelect(canvasElement, 0)

    expect(language.value).toBe('en-US')
    for (const locale of window.LOCALES) {
      expect(within(language).getByRole('option', { name: locale.lng })).toBeInstanceOf(
        HTMLOptionElement,
      )
    }

    const japanese = window.LOCALES.find(({ locale }) => locale === 'ja-JP')
    if (!japanese) throw new Error('ja-JP locale was not registered')
    await userEvent.selectOptions(language, japanese.locale)
    await waitFor(() => expect(getStore('config.poi.misc.language')).toBe('ja-JP'))
    await waitFor(() => expect(i18next.language).toBe('ja-JP'))
    // Leave the selector on the exercised locale for the final canvas.
    expect(language.value).toBe('ja-JP')
  },
  render: () => (
    <Frame>
      <PoiConfig />
    </Frame>
  ),
} satisfies Story

export const ShortcutConfigRecording = {
  play: async ({ canvasElement }) => {
    const shortcutItems = canvasElement.querySelectorAll('.shortcut-config')
    expect(shortcutItems).toHaveLength(2)

    const searchShortcut = shortcutItems[1]
    expect(searchShortcut).toBeInstanceOf(HTMLElement)
    if (!(searchShortcut instanceof HTMLElement)) {
      throw new Error('search shortcut was not rendered')
    }
    const shortcut = within(searchShortcut)

    expect(shortcut.getByText('CmdOrCtrl+F')).toBeVisible()
    await userEvent.click(shortcut.getByRole('button', { name: i18next.t('setting:Change') }))
    await waitFor(() =>
      expect(
        within(document.body).getByText(i18next.t('setting:Press the key, or Esc to cancel')),
      ).toBeVisible(),
    )

    pressKey('Escape', 27)
    await waitFor(() =>
      expect(
        within(document.body).queryByText(i18next.t('setting:Press the key, or Esc to cancel')),
      ).toBeNull(),
    )
    expect(getStore('config.poi.shortcut.search')).toBe('CmdOrCtrl+F')

    await userEvent.click(shortcut.getByRole('button', { name: i18next.t('setting:Remove') }))
    await waitFor(() => expect(getStore('config.poi.shortcut.search')).toBe(''))
    expect(shortcut.getByText(i18next.t('setting:Key not set'))).toBeVisible()

    // Record a fresh shortcut and leave it visible for the final canvas.
    await userEvent.click(shortcut.getByRole('button', { name: i18next.t('setting:Set') }))
    await waitFor(() =>
      expect(
        within(document.body).getByText(i18next.t('setting:Press the key, or Esc to cancel')),
      ).toBeVisible(),
    )
    pressKey('k', 75)
    await waitFor(() => expect(getStore('config.poi.shortcut.search')).toBe('K'))
    expect(shortcut.getByText('K')).toBeVisible()
  },
  render: () => (
    <Frame>
      <AdvancedConfig />
    </Frame>
  ),
} satisfies Story

/**
 * `LimitFps` is a production sub-panel but `AdvancedConfig` does not currently
 * mount it, so render the component directly to keep the state selectable.
 */
export const LimitFpsEnabled = {
  parameters: {
    portState: createPresetPortState({
      config: {
        poi: {
          misc: {
            limitFps: {
              enabled: true,
              value: 60,
            },
          },
        },
      },
    }),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const limitSwitch = canvas.getByRole('checkbox', {
      name: i18next.t('setting:Limit max FPS'),
    })
    const slider = canvas.getByRole('slider')

    expect(limitSwitch).toBeChecked()
    expect(slider).toHaveAttribute('aria-valuenow', '60')
    expect(slider).not.toHaveAttribute('aria-disabled', 'true')

    slider.focus()
    fireEvent.keyDown(slider, { key: 'ArrowRight' })
    await waitFor(() => expect(slider).toHaveAttribute('aria-valuenow', '65'))
    fireEvent.keyUp(slider, { key: 'ArrowRight' })
    await waitFor(() => expect(getStore('config.poi.misc.limitFps.value')).toBe(65))

    await userEvent.click(limitSwitch)
    await waitFor(() => expect(getStore('config.poi.misc.limitFps.enabled')).toBe(false))
    expect(slider).toHaveAttribute('aria-disabled', 'true')

    // Restore the advertised enabled state for the final canvas.
    await userEvent.click(limitSwitch)
    await waitFor(() => expect(getStore('config.poi.misc.limitFps.enabled')).toBe(true))
    expect(slider).not.toHaveAttribute('aria-disabled', 'true')
  },
  render: () => (
    <Frame>
      <LimitFps />
    </Frame>
  ),
} satisfies Story
