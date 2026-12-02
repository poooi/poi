import type { Meta, StoryObj } from '@storybook/react-vite'

import React from 'react'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import { styled } from 'styled-components'
import { ShipContextMenuHint } from 'views/components/ship-parts/ship-context-menu'
import { config } from 'views/env'
import i18next from 'views/env-parts/i18next'

import { createPresetPortState } from '../../../.storybook/fixtures/presets'

const Frame = styled.div`
  width: 360px;
`

const getDismissButton = (canvasElement: HTMLElement): HTMLElement => {
  const button = canvasElement.querySelector('.ship-context-menu-hint button')
  expect(button).toBeInstanceOf(HTMLElement)
  if (!(button instanceof HTMLElement)) throw new Error('hint dismiss button not rendered')
  return button
}

const meta = {
  parameters: {
    layout: 'centered',
  },
  title: 'Foundation/ContextMenuHint',
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

export const DefaultHint = {
  parameters: {
    a11y: {
      // The production hint's dismiss button is icon-only with its label in a
      // Tooltip, so axe reports button-name. Legacy markup, left as-is.
      test: 'todo',
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const hintText = i18next.t('main:Right-click a ship for more options')

    expect(canvas.getByText(hintText)).toBeVisible()
    expect(config.get('poi.misc.shipContextMenuHintDismissed')).toBe(false)
    expect(getDismissButton(canvasElement)).toBeVisible()
  },
  render: () => (
    <Frame>
      <ShipContextMenuHint />
    </Frame>
  ),
} satisfies Story

export const DismissibleHint = {
  parameters: {
    a11y: {
      // Same production icon-only dismiss button as DefaultHint.
      test: 'todo',
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const hintText = i18next.t('main:Right-click a ship for more options')

    expect(canvas.getByText(hintText)).toBeVisible()
    const dismiss = getDismissButton(canvasElement)
    await userEvent.hover(dismiss)
    await waitFor(() => {
      expect(within(document.body).getByText(i18next.t('main:Got it'))).toBeVisible()
    })

    // Dismissing goes through the real config-backed ship hint, so the flag is
    // persisted and the store subscription hides the hint immediately.
    await userEvent.click(dismiss)
    await waitFor(() =>
      expect(config.get('poi.misc.shipContextMenuHintDismissed')).toBe(true),
    )
    await waitFor(() => {
      expect(canvasElement.querySelector('.ship-context-menu-hint')).toBeNull()
    })
    expect(canvas.queryByText(hintText)).toBeNull()
  },
  render: () => (
    <Frame>
      <ShipContextMenuHint />
    </Frame>
  ),
} satisfies Story

export const DismissedState = {
  parameters: {
    portState: createPresetPortState({
      config: {
        poi: {
          misc: {
            shipContextMenuHintDismissed: true,
          },
        },
      },
    }),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    expect(config.get('poi.misc.shipContextMenuHintDismissed')).toBe(true)
    expect(canvasElement.querySelector('.ship-context-menu-hint')).toBeNull()
    expect(canvas.queryByText(i18next.t('main:Right-click a ship for more options'))).toBeNull()
  },
  render: () => (
    <Frame>
      <ShipContextMenuHint />
      <p>The hint stays hidden while its dismissal flag is set.</p>
    </Frame>
  ),
} satisfies Story
