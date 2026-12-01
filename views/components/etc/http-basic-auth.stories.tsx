import type { Meta, StoryObj } from '@storybook/react-vite'

import { Button } from '@blueprintjs/core'
import React from 'react'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import { styled } from 'styled-components'
import i18next from 'views/env-parts/i18next'

import { emitRendererEvent } from '../../../.storybook/shims/electron'
import BasicAuth from './http-basic-auth'

const Harness = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 300px;
`

const requestCredentials = () => emitRendererEvent('http-basic-auth')

const HttpBasicAuthHarness = () => (
  <Harness>
    <Button onClick={requestCredentials} text="Simulate authentication request" />
    <BasicAuth />
  </Harness>
)

const getDialog = (): HTMLElement => {
  const dialog = document.body.querySelector('.bp6-dialog')
  expect(dialog).toBeInstanceOf(HTMLElement)
  if (!(dialog instanceof HTMLElement)) throw new Error('basic-auth dialog not rendered')
  return dialog
}

const openDialog = async (canvasElement: HTMLElement): Promise<HTMLElement> => {
  await userEvent.click(
    within(canvasElement).getByRole('button', { name: 'Simulate authentication request' }),
  )
  await waitFor(() =>
    expect(document.body.querySelector('.bp6-dialog')).toBeInstanceOf(HTMLElement),
  )
  // The overlay fades the dialog in; wait for the transition before reading it.
  await waitFor(() => expect(getDialog()).toBeVisible())
  return getDialog()
}

const getInputs = (dialog: HTMLElement) => {
  const username = within(dialog).getByPlaceholderText(i18next.t('others:Username'))
  const password = within(dialog).getByPlaceholderText(i18next.t('others:Password'))
  return { password, username }
}

const meta = {
  parameters: {
    layout: 'centered',
  },
  title: 'Chrome/HttpBasicAuth',
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

export const SubmitCredentials = {
  parameters: {
    a11y: {
      // Production FormGroup labels are not associated with their inputs and
      // rely on the placeholder for context (axe label). Legacy form markup,
      // left as-is.
      test: 'todo',
    },
  },
  play: async ({ canvasElement }) => {
    const dialog = await openDialog(canvasElement)
    expect(within(dialog).getByText(i18next.t('others:Website requires login'))).toBeVisible()

    const { password, username } = getInputs(dialog)
    expect(username).toBeInstanceOf(HTMLInputElement)
    expect(password).toBeInstanceOf(HTMLInputElement)
    if (!(username instanceof HTMLInputElement) || !(password instanceof HTMLInputElement)) return
    expect(password.type).toBe('password')

    await userEvent.type(username, 'teitoku')
    await userEvent.type(password, 'secret')
    expect(username.value).toBe('teitoku')
    expect(password.value).toBe('secret')

    await userEvent.click(within(dialog).getByRole('button', { name: i18next.t('others:Confirm') }))
    await waitFor(() => expect(document.body.querySelector('.bp6-dialog')).toBeNull())

    // Submitting clears the fields, so the next request starts empty.
    const reopened = await openDialog(canvasElement)
    const inputs = getInputs(reopened)
    expect(inputs.username).toHaveProperty('value', '')
    expect(inputs.password).toHaveProperty('value', '')
  },
  render: () => <HttpBasicAuthHarness />,
} satisfies Story

export const CancelKeepsCredentials = {
  parameters: {
    a11y: {
      // Same production label association issue as SubmitCredentials.
      test: 'todo',
    },
  },
  play: async ({ canvasElement }) => {
    const dialog = await openDialog(canvasElement)
    const { password, username } = getInputs(dialog)
    await userEvent.type(username, 'teitoku')
    await userEvent.type(password, 'secret')

    await userEvent.click(within(dialog).getByRole('button', { name: i18next.t('others:Cancel') }))
    await waitFor(() => expect(document.body.querySelector('.bp6-dialog')).toBeNull())

    // Cancelling only dismisses the prompt; the typed values are still there if
    // the site asks again.
    const reopened = await openDialog(canvasElement)
    const inputs = getInputs(reopened)
    expect(inputs.username).toHaveProperty('value', 'teitoku')
    expect(inputs.password).toHaveProperty('value', 'secret')
  },
  render: () => <HttpBasicAuthHarness />,
} satisfies Story
