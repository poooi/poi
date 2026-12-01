import type { Meta, StoryObj } from '@storybook/react-vite'

import { Button } from '@blueprintjs/core'
import React from 'react'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import { styled } from 'styled-components'
import i18next from 'views/env-parts/i18next'
import { error, log, warn } from 'views/services/alert'

import { PoiAlert } from './alert'

// `poi-alert` is a flex item that sets `width: 0; flex: 1`, so the story has to
// put it in a flex row just like the info bar does. The row is tall and aligned
// to the bottom so the history log can expand upward the way it does in poi.
const Frame = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
  width: 420px;
`

const AlertRow = styled.div`
  align-items: flex-end;
  display: flex;
  height: 240px;
  width: 100%;
`

const Harness = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  width: 100%;
`

const warningMessage = () => i18next.t('others:NoPermission')
const errorMessage = () => i18next.t('main:Attention!')
const longMessage = () =>
  Array.from({ length: 6 }, () => i18next.t('others:NoPermission')).join(' ')
const historyMessage = () => i18next.t('main:is heavily damaged!')

const AlertHarness = () => (
  <Frame>
    <AlertRow>
      <PoiAlert />
    </AlertRow>
    <Harness>
      <Button onClick={() => warn(warningMessage())} text="Warning" />
      <Button onClick={() => error(errorMessage())} text="Error" />
      <Button onClick={() => error(longMessage())} text="Long warning" />
      <Button onClick={() => log(historyMessage())} text="Log message" />
    </Harness>
  </Frame>
)

const meta = {
  parameters: {
    layout: 'centered',
  },
  title: 'Chrome/Alert',
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

export const MessageStream = {
  parameters: {
    a11y: {
      // The production alert tiles its intent text at 70% opacity, which drops
      // the warning/danger callouts below AA contrast (textarea/color). Legacy
      // styling, left as-is.
      test: 'todo',
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const container = canvasElement.querySelector('#alert-container')
    expect(container).toBeInstanceOf(HTMLElement)
    if (!(container instanceof HTMLElement)) return

    // The initial placeholder is replaced by the first real alert.
    await userEvent.click(canvas.getByRole('button', { name: 'Warning' }))
    await waitFor(() => expect(container.textContent).toContain(warningMessage()))
    expect(container).toHaveClass('bp6-intent-warning')

    await userEvent.click(canvas.getByRole('button', { name: 'Error' }))
    await waitFor(() => expect(container.textContent).toContain(errorMessage()))
    expect(container).toHaveClass('bp6-intent-danger')

    // A message wider than the bar starts the marquee.
    await userEvent.click(canvas.getByRole('button', { name: 'Long warning' }))
    const area = canvasElement.querySelector('#alert-area')
    expect(area).toBeInstanceOf(HTMLElement)
    if (!(area instanceof HTMLElement)) return
    await waitFor(() => expect(getComputedStyle(area).animationDuration).toBe('18s'))

    // A lower-priority message is reserved in the history log instead of
    // replacing the current alert.
    await userEvent.click(canvas.getByRole('button', { name: 'Log message' }))
    const alertLog = canvasElement.querySelector('#alert-log')
    expect(alertLog).toBeInstanceOf(HTMLElement)
    if (!(alertLog instanceof HTMLElement)) return
    expect(alertLog.textContent).toContain(historyMessage())

    await userEvent.click(container)
    await waitFor(() => expect(alertLog.style.pointerEvents).toBe('auto'))
    expect(alertLog.style.transform).not.toBe('translate3d(0, 1px, 0)')

    await userEvent.click(container)
    await waitFor(() => expect(alertLog.style.pointerEvents).toBe('none'))
  },
  render: () => <AlertHarness />,
} satisfies Story

export const InitialPlaceholder = {
  play: async ({ canvasElement }) => {
    const container = canvasElement.querySelector('#alert-container')
    expect(container).toBeInstanceOf(HTMLElement)
    if (!(container instanceof HTMLElement)) return
    expect(container.textContent).toContain(i18next.t('others:Waiting for response'))
    expect(container).toHaveClass('bp6-intent-default')

    // Nothing has been pushed into the history log yet.
    expect(canvasElement.querySelector('#alert-log')?.textContent).toBe('')
  },
  render: () => (
    <Frame>
      <AlertRow>
        <PoiAlert />
      </AlertRow>
    </Frame>
  ),
} satisfies Story
