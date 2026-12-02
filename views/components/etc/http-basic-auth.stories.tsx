import type { Meta, StoryObj } from '@storybook/react-vite'

import { Button } from '@blueprintjs/core'
import React from 'react'
import { expect, spyOn, userEvent, waitFor, within } from 'storybook/test'
import { styled } from 'styled-components'
import i18next from 'views/env-parts/i18next'

import { emitRendererEvent, ipcRenderer } from '../../../.storybook/shims/electron'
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

const waitForClosedDialog = async (): Promise<void> => {
  await waitFor(() => expect(document.body.querySelector('.bp6-dialog')).toBeNull())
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
  expect(username).toBeInstanceOf(HTMLInputElement)
  expect(password).toBeInstanceOf(HTMLInputElement)
  if (!(username instanceof HTMLInputElement) || !(password instanceof HTMLInputElement)) {
    throw new Error('basic-auth inputs not rendered')
  }
  return { password, username }
}

const CREDENTIAL_USER = 'teitoku'
const CREDENTIAL_PASSWORD = 'secret'

const fillCredentials = async (dialog: HTMLElement) => {
  const { password, username } = getInputs(dialog)
  await userEvent.type(username, CREDENTIAL_USER)
  await userEvent.type(password, CREDENTIAL_PASSWORD)
  expect(username.value).toBe(CREDENTIAL_USER)
  expect(password.value).toBe(CREDENTIAL_PASSWORD)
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

export const OpenPrompt = {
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
    expect(username.value).toBe('')
    expect(password.value).toBe('')
    expect(password.type).toBe('password')
  },
  render: () => <HttpBasicAuthHarness />,
} satisfies Story

export const FilledCredentials = {
  parameters: {
    a11y: {
      // Same production label association issue as OpenPrompt.
      test: 'todo',
    },
  },
  play: async ({ canvasElement }) => {
    const dialog = await openDialog(canvasElement)
    await fillCredentials(dialog)
  },
  render: () => <HttpBasicAuthHarness />,
} satisfies Story

export const ClosedIdle = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    expect(
      canvas.getByRole('button', { name: 'Simulate authentication request' }),
    ).toBeVisible()
    expect(document.body.querySelector('.bp6-dialog')).toBeNull()
    expect(
      within(document.body).queryByText(i18next.t('others:Website requires login')),
    ).toBeNull()
  },
  render: () => <HttpBasicAuthHarness />,
} satisfies Story

export const SubmitCredentials = {
  parameters: {
    a11y: {
      // Same production label association issue as OpenPrompt.
      test: 'todo',
    },
  },
  play: async ({ canvasElement }) => {
    const sendSpy = spyOn(ipcRenderer, 'send')

    try {
      const dialog = await openDialog(canvasElement)
      await fillCredentials(dialog)

      await userEvent.click(
        within(dialog).getByRole('button', { name: i18next.t('others:Confirm') }),
      )
      await waitForClosedDialog()

      // Submitting hands the credentials to the main process, then clears the
      // fields so the next request starts empty.
      await waitFor(() =>
        expect(sendSpy).toHaveBeenCalledWith(
          'basic-auth-info',
          CREDENTIAL_USER,
          CREDENTIAL_PASSWORD,
        ),
      )

      const reopened = await openDialog(canvasElement)
      const inputs = getInputs(reopened)
      expect(inputs.username.value).toBe('')
      expect(inputs.password.value).toBe('')
    } finally {
      sendSpy.mockRestore()
    }
  },
  render: () => <HttpBasicAuthHarness />,
} satisfies Story

export const CancelKeepsCredentials = {
  parameters: {
    a11y: {
      // Same production label association issue as OpenPrompt.
      test: 'todo',
    },
  },
  play: async ({ canvasElement }) => {
    const dialog = await openDialog(canvasElement)
    await fillCredentials(dialog)

    await userEvent.click(within(dialog).getByRole('button', { name: i18next.t('others:Cancel') }))
    await waitForClosedDialog()

    // Cancelling only dismisses the prompt; the typed values are still there if
    // the site asks again.
    const reopened = await openDialog(canvasElement)
    const inputs = getInputs(reopened)
    expect(inputs.username.value).toBe(CREDENTIAL_USER)
    expect(inputs.password.value).toBe(CREDENTIAL_PASSWORD)
  },
  render: () => <HttpBasicAuthHarness />,
} satisfies Story
