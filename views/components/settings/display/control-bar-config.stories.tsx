import type { Meta, StoryObj } from '@storybook/react-vite'

import React from 'react'
import { expect, fireEvent, userEvent, waitFor, within } from 'storybook/test'
import { styled } from 'styled-components'
import { getStore } from 'views/create-store'
import i18next from 'views/env-parts/i18next'

import { createPresetPortState } from '../../../../.storybook/fixtures/presets'
import { ControlBarConfig } from './control-bar-config'

// about as wide as the settings panel beside a 1200px game
const Frame = styled.div`
  width: 420px;
`

const meta = {
  component: ControlBarConfig,
  parameters: {
    layout: 'centered',
    portState: createPresetPortState(),
  },
  title: 'Settings/Display/Control bar',
  render: () => (
    <Frame>
      <ControlBarConfig />
    </Frame>
  ),
} satisfies Meta<typeof ControlBarConfig>

export default meta

type Story = StoryObj<typeof meta>

const chip = (canvasElement: HTMLElement, name: string) =>
  within(canvasElement).getByRole('button', { name })

const storedOrder = () => getStore('config.poi.control.order')

/** Placement and alternate buttons in the details area, without dragging. */
export const EditWithDetails = {
  play: async ({ canvasElement }) => {
    // the default layout: three buttons, the chevron, then the drawer
    const cache = chip(canvasElement, i18next.t('others:Open cache dir'))
    await userEvent.click(cache)

    await userEvent.click(within(canvasElement).getByText(i18next.t('setting:Bar')))
    await waitFor(() =>
      expect(storedOrder()).toEqual([
        'devtools',
        'screenshot',
        'volume',
        'cacheDir',
        'chevron',
        'screenshotDir',
        'adjust',
        'lock',
        'refresh',
      ]),
    )

    // re-picking the placement a button already has leaves the order alone
    const before = storedOrder()
    await userEvent.click(chip(canvasElement, i18next.t('others:Developer Tools')))
    await userEvent.click(within(canvasElement).getByText(i18next.t('setting:Bar')))
    expect(storedOrder()).toEqual(before)

    await userEvent.click(chip(canvasElement, i18next.t('others:Take a screenshot')))
    await userEvent.click(within(canvasElement).getByText(i18next.t('setting:Separate')))
    await waitFor(() =>
      expect(getStore('config.poi.control.alternate')).toEqual({ screenshot: 'separate' }),
    )
    // the separated alternate shows up beside its button
    expect(chip(canvasElement, i18next.t('others:Copy screenshot to clipboard'))).toBeInstanceOf(
      HTMLElement,
    )

    await userEvent.click(within(canvasElement).getByText(i18next.t('setting:Right click only')))
    await waitFor(() =>
      expect(getStore('config.poi.control.alternate')).toEqual({ screenshot: 'contextmenu' }),
    )
    expect(
      within(canvasElement).queryByRole('button', {
        name: i18next.t('others:Copy screenshot to clipboard'),
      }),
    ).toBeNull()
  },
} satisfies Story

/** Fires a native drag from `source` that ends at (x, y), wherever that is on the page. */
const dragTo = (source: HTMLElement, x: number, y: number) => {
  const dataTransfer = new DataTransfer()
  const at = { dataTransfer, clientX: x, clientY: y }
  fireEvent.dragStart(source, { dataTransfer })
  fireEvent.dragOver(document.body, at)
  fireEvent.drop(document.body, at)
  fireEvent.dragEnd(source, { dataTransfer })
}

const center = (element: Element) => {
  const { left, right, top, bottom } = element.getBoundingClientRect()
  return { x: (left + right) / 2, y: (top + bottom) / 2 }
}

/** Dragging a button onto the hidden zone hides it. */
export const DragToHide = {
  play: async ({ canvasElement }) => {
    const volume = chip(canvasElement, i18next.t('setting:Mute or unmute the game'))
    const source = volume.parentElement
    expect(source).toBeInstanceOf(HTMLElement)
    if (!source) return
    const zone = within(canvasElement).getByText(i18next.t('setting:control-bar-hidden-empty'))
    const { x, y } = center(zone)
    dragTo(source, x, y)
    await waitFor(() => expect(getStore('config.poi.control.hidden')).toEqual(['volume']))
  },
} satisfies Story

/** A drop well above the row still lands by its x position. */
export const DragOffTheRow = {
  play: async ({ canvasElement }) => {
    const refresh = chip(canvasElement, i18next.t('others:Refresh game'))
    const source = refresh.parentElement
    expect(source).toBeInstanceOf(HTMLElement)
    if (!source) return
    // the left half of the first button, 60px above the row
    const first = chip(canvasElement, i18next.t('others:Developer Tools')).getBoundingClientRect()
    dragTo(source, first.left + 4, first.top - 60)
    await waitFor(() => expect(storedOrder()?.[0]).toBe('refresh'))
  },
} satisfies Story

/** Hovering a popup-mode button in the row shows its alternate above it, as on the bar. */
export const PopupPreview = {
  play: async ({ canvasElement }) => {
    await userEvent.hover(chip(canvasElement, i18next.t('others:Developer Tools')))
    await waitFor(() =>
      expect(
        canvasElement.querySelector('[data-control-item="devtools"] .context-icon-badge'),
      ).not.toBeNull(),
    )
    await userEvent.unhover(chip(canvasElement, i18next.t('others:Developer Tools')))
    await waitFor(() =>
      expect(
        canvasElement.querySelector('[data-control-item="devtools"] .context-icon-badge'),
      ).toBeNull(),
    )
  },
} satisfies Story
