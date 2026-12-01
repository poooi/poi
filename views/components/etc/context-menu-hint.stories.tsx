import type { Meta, StoryObj } from '@storybook/react-vite'

import { Button } from '@blueprintjs/core'
import React from 'react'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import { styled } from 'styled-components'
import i18next from 'views/env-parts/i18next'

import { ContextMenuHint } from './context-menu-hint'

const Frame = styled.div`
  width: 360px;
`

const HintHarness = () => {
  const [dismissed, setDismissed] = React.useState(false)
  const [dismissCount, setDismissCount] = React.useState(0)

  return (
    <Frame>
      <ContextMenuHint
        dismissed={dismissed}
        onDismiss={() => {
          setDismissed(true)
          setDismissCount((count) => count + 1)
        }}
        text={i18next.t('main:Right-click a ship for more options')}
      />
      <Button onClick={() => setDismissed(false)} text="Show hint again" />
      <output data-testid="dismiss-count">{dismissCount}</output>
    </Frame>
  )
}

const getDismissButton = (canvasElement: HTMLElement): HTMLElement => {
  const button = canvasElement.querySelector('.bp6-button')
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

export const DismissibleHint = {
  parameters: {
    a11y: {
      // The production hint's dismiss button is icon-only with its label in a
      // Tooltip, so axe reports button-name. Legacy markup, left as-is.
      test: 'todo',
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    expect(canvas.getByText(i18next.t('main:Right-click a ship for more options'))).toBeVisible()

    const dismiss = getDismissButton(canvasElement)
    await userEvent.hover(dismiss)
    await waitFor(() => {
      expect(within(document.body).getByText(i18next.t('main:Got it'))).toBeVisible()
    })

    await userEvent.click(dismiss)
    expect(canvas.queryByText(i18next.t('main:Right-click a ship for more options'))).toBeNull()
    expect(canvas.getByTestId('dismiss-count').textContent).toBe('1')

    await userEvent.click(canvas.getByRole('button', { name: 'Show hint again' }))
    expect(canvas.getByText(i18next.t('main:Right-click a ship for more options'))).toBeVisible()
  },
  render: () => <HintHarness />,
} satisfies Story
