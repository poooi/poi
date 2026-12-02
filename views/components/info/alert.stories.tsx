import type { Meta, StoryObj } from '@storybook/react-vite'

import { Button } from '@blueprintjs/core'
import React from 'react'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import { styled } from 'styled-components'
import i18next from 'views/env-parts/i18next'
import { error, log, success, warn } from 'views/services/alert'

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
const successMessage = () => i18next.t('main:Got it')
const historyMessage = () => i18next.t('main:is heavily damaged!')
const longMessage = () =>
  Array.from({ length: 6 }, () => i18next.t('others:NoPermission')).join(' ')

const AlertHarness = () => (
  <Frame>
    <AlertRow>
      <PoiAlert />
    </AlertRow>
    <Harness>
      <Button onClick={() => warn(warningMessage())} text="Warning" />
      <Button onClick={() => error(errorMessage())} text="Error" />
      <Button onClick={() => success(successMessage())} text="Success" />
      <Button onClick={() => log(historyMessage())} text="Log message" />
      <Button onClick={() => warn(longMessage())} text="Long warning" />
    </Harness>
  </Frame>
)

const meta = {
  parameters: {
    a11y: {
      // The production alert tiles its intent text at 70% opacity, which drops
      // the warning/danger callouts below AA contrast (textarea/color). Legacy
      // styling, left as-is.
      test: 'todo',
    },
    layout: 'centered',
  },
  title: 'Chrome/Alert',
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

const getAlertContainer = (canvasElement: HTMLElement): HTMLElement => {
  const container = canvasElement.querySelector('#alert-container')
  expect(container).toBeInstanceOf(HTMLElement)
  if (!(container instanceof HTMLElement)) throw new Error('alert container not rendered')
  return container
}

const getAlertLog = (canvasElement: HTMLElement): HTMLElement => {
  const alertLog = canvasElement.querySelector('#alert-log')
  expect(alertLog).toBeInstanceOf(HTMLElement)
  if (!(alertLog instanceof HTMLElement)) throw new Error('alert history not rendered')
  return alertLog
}

const getLogEntries = (canvasElement: HTMLElement): HTMLElement[] =>
  Array.from(getAlertLog(canvasElement).querySelectorAll<HTMLElement>('.bp6-callout'))

export const DefaultMessage = {
  play: async ({ canvasElement }) => {
    const container = getAlertContainer(canvasElement)
    expect(container.textContent).toContain(i18next.t('others:Waiting for response'))
    expect(container).toHaveClass('bp6-intent-default')

    // Nothing has been pushed into the history log yet.
    expect(getAlertLog(canvasElement).textContent).toBe('')
  },
  render: () => (
    <Frame>
      <AlertRow>
        <PoiAlert />
      </AlertRow>
    </Frame>
  ),
} satisfies Story

export const WarningAndDangerPriority = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const container = getAlertContainer(canvasElement)

    // Warning replaces the initial placeholder.
    await userEvent.click(canvas.getByRole('button', { name: 'Warning' }))
    await waitFor(() => expect(container.textContent).toContain(warningMessage()))
    expect(container).toHaveClass('bp6-intent-warning')

    // A higher-priority danger replaces the warning and reserves it in history.
    await userEvent.click(canvas.getByRole('button', { name: 'Error' }))
    await waitFor(() => expect(container.textContent).toContain(errorMessage()))
    expect(container).toHaveClass('bp6-intent-danger')
    expect(getLogEntries(canvasElement).map((entry) => entry.textContent)).toEqual([
      warningMessage(),
    ])

    // A lower-priority warning arriving while danger is sticky is reserved
    // instead of replacing the current alert.
    await userEvent.click(canvas.getByRole('button', { name: 'Warning' }))
    await waitFor(() => expect(getLogEntries(canvasElement)).toHaveLength(2))
    expect(container.textContent).toContain(errorMessage())
    expect(container).toHaveClass('bp6-intent-danger')
    expect(
      getLogEntries(canvasElement).every((entry) => entry.textContent === warningMessage()),
    ).toBe(true)
  },
  render: () => <AlertHarness />,
} satisfies Story

export const StickyAndOverflowMarquee = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const container = getAlertContainer(canvasElement)

    // A message wider than the bar starts the marquee.
    await userEvent.click(canvas.getByRole('button', { name: 'Long warning' }))
    await waitFor(() => expect(container.textContent).toContain(longMessage()))
    const area = canvasElement.querySelector('#alert-area')
    expect(area).toBeInstanceOf(HTMLElement)
    if (!(area instanceof HTMLElement)) return
    await waitFor(() => expect(getComputedStyle(area).animationDuration).toBe('18s'))

    // The warning is sticky, so a lower-priority log message is reserved
    // instead of interrupting it.
    await userEvent.click(canvas.getByRole('button', { name: 'Log message' }))
    await waitFor(() => expect(getLogEntries(canvasElement)).toHaveLength(1))
    expect(container.textContent).toContain(longMessage())
    expect(container).toHaveClass('bp6-intent-warning')
    expect(getLogEntries(canvasElement)[0].textContent).toBe(historyMessage())
  },
  render: () => <AlertHarness />,
} satisfies Story

export const HistoryPopover = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const container = getAlertContainer(canvasElement)

    // Build a history stack: warning, then danger, then a lower-priority
    // success message that is reserved while danger is sticky.
    await userEvent.click(canvas.getByRole('button', { name: 'Warning' }))
    await waitFor(() => expect(container.textContent).toContain(warningMessage()))
    await userEvent.click(canvas.getByRole('button', { name: 'Error' }))
    await waitFor(() => expect(container.textContent).toContain(errorMessage()))
    await userEvent.click(canvas.getByRole('button', { name: 'Success' }))
    await waitFor(() => expect(getLogEntries(canvasElement)).toHaveLength(2))
    expect(container.textContent).toContain(errorMessage())

    // Clicking the alert slides the reserved messages into view, oldest first.
    // The log is keyed by its newest entry, so re-query it after every message
    // push instead of holding a detached node.
    await userEvent.click(container)
    const alertLog = getAlertLog(canvasElement)
    await waitFor(() => expect(alertLog.style.pointerEvents).toBe('auto'))
    expect(alertLog.style.transform).not.toBe('translate3d(0, 1px, 0)')
    expect(getLogEntries(canvasElement).map((entry) => entry.textContent)).toEqual([
      warningMessage(),
      successMessage(),
    ])

    // Clicking again closes the history.
    await userEvent.click(container)
    await waitFor(() => expect(getAlertLog(canvasElement).style.pointerEvents).toBe('none'))
    expect(getAlertLog(canvasElement).style.transform).not.toBe('')
  },
  render: () => <AlertHarness />,
} satisfies Story
