import type { Meta, StoryObj } from '@storybook/react-vite'

import { Button, Intent } from '@blueprintjs/core'
import React from 'react'
import { useTranslation } from 'react-i18next'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import { styled } from 'styled-components'
import i18next from 'views/env-parts/i18next'
import { toggleModal } from 'views/env-parts/modal'

import ModalTrigger from './modal'

const Harness = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 300px;
`

const ModalHarness = () => {
  const { t: tMain } = useTranslation('main')
  const { t: tOthers } = useTranslation('others')
  const [lastAction, setLastAction] = React.useState('none')

  const openInfo = () => {
    toggleModal(tMain('Attention!'), <p>Lv. 99 - 大和改二 {tMain('is heavily damaged!')}</p>, [])
  }

  const openChoice = () => {
    toggleModal(tMain('Attention!'), <p>Lv. 99 - 大和改二 {tMain('is heavily damaged!')}</p>, [
      {
        name: tOthers('Confirm'),
        func: () => setLastAction('confirm'),
        intent: Intent.PRIMARY,
      },
      {
        name: tOthers('Refresh page'),
        func: () => setLastAction('refresh'),
        intent: Intent.WARNING,
      },
    ])
  }

  return (
    <Harness>
      <Button onClick={openInfo} text="Open info dialog" />
      <Button onClick={openChoice} text="Open choice dialog" />
      <output data-testid="last-action">{lastAction}</output>
      <ModalTrigger />
    </Harness>
  )
}

const getDialog = (): HTMLElement => {
  const dialog = document.body.querySelector('.bp6-dialog')
  expect(dialog).toBeInstanceOf(HTMLElement)
  if (!(dialog instanceof HTMLElement)) throw new Error('modal dialog not rendered')
  return dialog
}

const clickFooterButton = async (dialog: HTMLElement, text: string) => {
  const button = within(dialog)
    .getAllByRole('button')
    .find((candidate) => candidate.textContent?.trim() === text)
  expect(button).toBeInstanceOf(HTMLElement)
  if (!(button instanceof HTMLElement)) throw new Error(`footer button "${text}" not rendered`)
  await userEvent.click(button)
}

const waitForDialog = async (): Promise<HTMLElement> => {
  await waitFor(() =>
    expect(document.body.querySelector('.bp6-dialog')).toBeInstanceOf(HTMLElement),
  )
  // The overlay fades the dialog in; wait for the transition before reading it.
  await waitFor(() => expect(getDialog()).toBeVisible())
  return getDialog()
}

const meta = {
  parameters: {
    layout: 'centered',
  },
  title: 'Chrome/Modal',
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

export const InfoDialog = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(canvas.getByRole('button', { name: 'Open info dialog' }))
    const dialog = await waitForDialog()

    expect(within(dialog).getByText(i18next.t('main:Attention!'))).toBeVisible()
    expect(dialog.textContent).toContain('大和改二')
    expect(dialog.textContent).toContain(i18next.t('main:is heavily damaged!'))

    // No custom footer: the dialog still offers the automatic Close button.
    await clickFooterButton(dialog, i18next.t('others:Close'))
    await waitFor(() => expect(document.body.querySelector('.bp6-dialog')).toBeNull())
  },
  render: () => <ModalHarness />,
} satisfies Story

export const MultipleFooterButtons = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(canvas.getByRole('button', { name: 'Open choice dialog' }))
    const dialog = await waitForDialog()

    const footerTexts = within(dialog)
      .getAllByRole('button')
      .map((button) => button.textContent?.trim())
    expect(footerTexts).toEqual(
      expect.arrayContaining([
        i18next.t('others:Cancel'),
        i18next.t('others:Confirm'),
        i18next.t('others:Refresh page'),
      ]),
    )

    await clickFooterButton(dialog, i18next.t('others:Confirm'))
    await waitFor(() => expect(document.body.querySelector('.bp6-dialog')).toBeNull())
    expect(canvas.getByTestId('last-action').textContent).toBe('confirm')

    // The dialog queue keeps working for the next request.
    await userEvent.click(canvas.getByRole('button', { name: 'Open choice dialog' }))
    await clickFooterButton(await waitForDialog(), i18next.t('others:Refresh page'))
    await waitFor(() => expect(document.body.querySelector('.bp6-dialog')).toBeNull())
    expect(canvas.getByTestId('last-action').textContent).toBe('refresh')
  },
  render: () => <ModalHarness />,
} satisfies Story
