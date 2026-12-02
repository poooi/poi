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

const LONG_CONTENT_LINES = Array.from({ length: 60 }, (_, index) => `Long dialog line ${index + 1}`)

const shipName = () => i18next.t('resources:大和改二')
const damagedContent = () => (
  <p>
    Lv. 99 - {shipName()} {i18next.t('main:is heavily damaged!')}
  </p>
)

const ModalHarness = () => {
  const { t: tMain } = useTranslation('main')
  const { t: tOthers } = useTranslation('others')
  const [lastAction, setLastAction] = React.useState('none')

  const openInfo = () => {
    toggleModal(tMain('Attention!'), damagedContent(), [])
  }

  const openChoice = () => {
    toggleModal(tMain('Attention!'), damagedContent(), [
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

  const openLong = () => {
    toggleModal(
      tMain('Attention!'),
      <div>
        {LONG_CONTENT_LINES.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </div>,
      [],
    )
  }

  return (
    <Harness>
      <Button onClick={openInfo} text="Open info dialog" />
      <Button onClick={openChoice} text="Open choice dialog" />
      <Button onClick={openLong} text="Open long dialog" />
      <output data-testid="last-action">{lastAction}</output>
      <ModalTrigger />
    </Harness>
  )
}

const QueuedModalHarness = () => {
  const [actions, setActions] = React.useState<string[]>([])
  const record = (action: string) => setActions((prev) => [...prev, action])

  const openQueue = () => {
    // The production `window.toggleModal` entry point queues both requests.
    window.toggleModal(i18next.t('main:Attention!'), <p>First queued dialog</p>, [
      {
        name: 'Next dialog',
        func: () => record('first'),
        intent: Intent.PRIMARY,
      },
    ])
    window.toggleModal(i18next.t('main:Attention!'), <p>Second queued dialog</p>, [
      {
        name: 'Finish queue',
        func: () => record('second'),
        intent: Intent.SUCCESS,
      },
    ])
  }

  return (
    <Harness>
      <Button onClick={openQueue} text="Open queued dialogs" />
      <output data-testid="queued-actions">{actions.join(',')}</output>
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

const getDialogBody = (dialog: HTMLElement): HTMLElement => {
  const body = dialog.querySelector('.bp6-dialog-body')
  expect(body).toBeInstanceOf(HTMLElement)
  if (!(body instanceof HTMLElement)) throw new Error('dialog body not rendered')
  return body
}

const meta = {
  parameters: {
    layout: 'centered',
  },
  title: 'Chrome/Modal',
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

export const SimpleConfirm = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(canvas.getByRole('button', { name: 'Open info dialog' }))
    const dialog = await waitForDialog()

    expect(within(dialog).getByText(i18next.t('main:Attention!'))).toBeVisible()
    expect(dialog.textContent).toContain(shipName())
    expect(dialog.textContent).toContain(i18next.t('main:is heavily damaged!'))

    // No custom footer: the dialog still offers the automatic Close button.
    await clickFooterButton(dialog, i18next.t('others:Close'))
    await waitFor(() => expect(document.body.querySelector('.bp6-dialog')).toBeNull())
  },
  render: () => <ModalHarness />,
} satisfies Story

export const MultiActionFooter = {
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

export const LongScrollableContent = {
  parameters: {
    a11y: {
      // The production DialogBody is a scrollable region with no focusable
      // content of its own (axe scrollable-region-focusable). Legacy markup.
      test: 'todo',
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(canvas.getByRole('button', { name: 'Open long dialog' }))
    const dialog = await waitForDialog()
    const body = getDialogBody(dialog)

    expect(body.textContent).toContain(LONG_CONTENT_LINES[0])
    expect(body.textContent).toContain(LONG_CONTENT_LINES[LONG_CONTENT_LINES.length - 1])
    // Blueprint marks the default DialogBody as a 70vh overflow container, so
    // the production dialog scrolls instead of growing past the viewport.
    expect(body.scrollHeight).toBeGreaterThan(body.clientHeight)

    body.scrollTop = body.scrollHeight
    expect(body.scrollTop).toBeGreaterThan(0)

    await clickFooterButton(dialog, i18next.t('others:Close'))
    await waitFor(() => expect(document.body.querySelector('.bp6-dialog')).toBeNull())
  },
  render: () => <ModalHarness />,
} satisfies Story

export const InteractiveTrigger = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(canvas.getByRole('button', { name: 'Open queued dialogs' }))
    const first = await waitForDialog()

    expect(first.textContent).toContain('First queued dialog')
    expect(first.textContent).not.toContain('Second queued dialog')

    await clickFooterButton(first, 'Next dialog')
    await waitFor(() => expect(getDialog().textContent).toContain('Second queued dialog'))
    expect(canvas.getByTestId('queued-actions').textContent).toBe('first')

    await clickFooterButton(getDialog(), 'Finish queue')
    await waitFor(() => expect(document.body.querySelector('.bp6-dialog')).toBeNull())
    expect(canvas.getByTestId('queued-actions').textContent).toBe('first,second')
  },
  render: () => <QueuedModalHarness />,
} satisfies Story
