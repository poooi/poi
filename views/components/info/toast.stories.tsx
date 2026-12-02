import type { Meta, StoryObj } from '@storybook/react-vite'

import { Button } from '@blueprintjs/core'
import React from 'react'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import { styled } from 'styled-components'
import i18next from 'views/env-parts/i18next'

import { createPresetPortState } from '../../../.storybook/fixtures/presets'
import { PoiToast } from './toast'

// The toaster is absolutely positioned when the game view is narrow enough.
const Frame = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
  height: 300px;
  padding: 12px;
  position: relative;
  width: 520px;
`

const ToastHarness = () => {
  const [actionCount, setActionCount] = React.useState(0)

  return (
    <Frame>
      <Button
        onClick={() =>
          window.toast(i18next.t('others:Resources'), {
            title: i18next.t('main:Got it'),
            type: 'success',
          })
        }
        text="Success toast"
      />
      <Button
        onClick={() => window.toast(i18next.t('main:Attention!'), { type: 'warning' })}
        text="Warning toast"
      />
      <Button
        onClick={() => window.toast(i18next.t('main:is heavily damaged!'), { type: 'error' })}
        text="Error toast"
      />
      <Button
        onClick={() =>
          window.toast(i18next.t('others:Resources'), {
            action: {
              onClick: () => setActionCount((count) => count + 1),
              text: i18next.t('others:Confirm'),
            },
            // Keep the action toast from timing out before play clicks it.
            timeout: 0,
            type: 'success',
          })
        }
        text="Action toast"
      />
      <output data-testid="action-count">{actionCount}</output>
      <PoiToast />
    </Frame>
  )
}

// PoiToast uses `usePortal={false}`, so toast DOM lives inside the story canvas.
const getToast = (canvasElement: HTMLElement, message: string): HTMLElement => {
  const toasts = Array.from(canvasElement.querySelectorAll('.bp6-toast'))
  const toast = toasts.find((candidate) => candidate.textContent?.includes(message))
  expect(toast).toBeInstanceOf(HTMLElement)
  if (!(toast instanceof HTMLElement)) throw new Error(`toast "${message}" not rendered`)
  return toast
}

const meta = {
  parameters: {
    layout: 'centered',
    portState: createPresetPortState(),
  },
  title: 'Chrome/Toast',
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

export const SuccessToast = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    await userEvent.click(canvas.getByRole('button', { name: 'Success toast' }))
    const success = await waitFor(() => getToast(canvasElement, i18next.t('others:Resources')))
    expect(success).toHaveClass('bp6-intent-success')
    expect(success.querySelector('strong')?.textContent).toBe(i18next.t('main:Got it'))
  },
  render: () => <ToastHarness />,
} satisfies Story

export const WarningAndDangerToasts = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    await userEvent.click(canvas.getByRole('button', { name: 'Warning toast' }))
    const warning = await waitFor(() => getToast(canvasElement, i18next.t('main:Attention!')))
    expect(warning).toHaveClass('bp6-intent-warning')

    // `error` is mapped to Blueprint's danger intent.
    await userEvent.click(canvas.getByRole('button', { name: 'Error toast' }))
    const errorToast = await waitFor(() =>
      getToast(canvasElement, i18next.t('main:is heavily damaged!')),
    )
    expect(errorToast).toHaveClass('bp6-intent-danger')
    expect(warning).toBeInstanceOf(HTMLElement)
  },
  render: () => <ToastHarness />,
} satisfies Story

export const InteractiveTrigger = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    // `window.toast` is the production trigger and forwards the action button.
    await userEvent.click(canvas.getByRole('button', { name: 'Action toast' }))
    const actionToast = await waitFor(() =>
      getToast(canvasElement, i18next.t('others:Resources')),
    )
    expect(actionToast).toHaveClass('bp6-intent-success')

    const action = within(actionToast).getByRole('button', {
      name: i18next.t('others:Confirm'),
    })
    await userEvent.click(action)
    expect(canvas.getByTestId('action-count').textContent).toBe('1')

    // Blueprint dismisses the toast asynchronously when its action is clicked.
    await waitFor(() =>
      expect(canvasElement.querySelectorAll('.bp6-toast')).toHaveLength(0),
    )

    // The component ignores empty messages instead of adding an empty toast.
    window.toast('')
    expect(canvasElement.querySelectorAll('.bp6-toast')).toHaveLength(0)

    await userEvent.click(canvas.getByRole('button', { name: 'Success toast' }))
    const successToast = await waitFor(() =>
      getToast(canvasElement, i18next.t('others:Resources')),
    )
    expect(successToast).toHaveClass('bp6-intent-success')
  },
  render: () => <ToastHarness />,
} satisfies Story
