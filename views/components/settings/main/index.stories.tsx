import type { Meta, StoryObj } from '@storybook/react-vite'

import React from 'react'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import { styled } from 'styled-components'
import { getStore } from 'views/create-store'
import i18next from 'views/env-parts/i18next'

import { createPresetPortState } from '../../../../.storybook/fixtures/presets'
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

const meta = {
  component: PoiConfig,
  parameters: {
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
    expect(within(language).getByRole('option', { name: '日本語' })).toBeInstanceOf(
      HTMLOptionElement,
    )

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
