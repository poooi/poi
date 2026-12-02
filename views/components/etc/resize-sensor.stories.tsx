import type { Meta, StoryObj } from '@storybook/react-vite'

import { Button } from '@blueprintjs/core'
import React, { useCallback, useState } from 'react'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import { styled } from 'styled-components'

import { ResizeSensor } from './resize-sensor'

const Stack = styled.div`
  align-items: flex-start;
  display: flex;
  flex-direction: column;
  gap: 12px;
`

const SmallWidth = 200
const LargeWidth = 600
const InitialWidth = 320

interface ResizeHarnessProps {
  initialWidth?: number
  resizable?: boolean
}

const ResizeHarness = ({
  initialWidth = InitialWidth,
  resizable = false,
}: ResizeHarnessProps) => {
  const [width, setWidth] = useState(initialWidth)
  const [reportedWidth, setReportedWidth] = useState<number | null>(null)

  const handleResize = useCallback((entries: ResizeObserverEntry[]) => {
    const entry = entries[0]
    if (!entry) return
    setReportedWidth(Math.round(entry.contentRect.width))
  }, [])

  return (
    <Stack>
      {resizable ? (
        <Button
          onClick={() =>
            setWidth((current) => (current === SmallWidth ? LargeWidth : SmallWidth))
          }
          text="Toggle width"
        />
      ) : null}
      <ResizeSensor onResize={handleResize}>
        <div
          data-testid="resize-target"
          style={{
            background: '#3db3b0',
            height: 40,
            transition: 'width 0.2s',
            width,
          }}
        />
      </ResizeSensor>
      <output data-testid="reported-width">{reportedWidth ?? 'measuring'}</output>
    </Stack>
  )
}

const getTarget = (canvasElement: HTMLElement): HTMLElement =>
  within(canvasElement).getByTestId('resize-target')

const getReportedWidth = (canvasElement: HTMLElement): HTMLElement =>
  within(canvasElement).getByTestId('reported-width')

const expectReportedWidth = async (canvasElement: HTMLElement, width: number) => {
  await waitFor(() => expect(getReportedWidth(canvasElement)).toHaveTextContent(String(width)))
}

const expectRenderedWidth = (canvasElement: HTMLElement, width: number) => {
  expect(Math.round(getTarget(canvasElement).getBoundingClientRect().width)).toBe(width)
}

const meta = {
  args: {
    initialWidth: InitialWidth,
  },
  component: ResizeHarness,
  parameters: {
    layout: 'centered',
  },
  title: 'Foundation/ResizeSensor',
} satisfies Meta<typeof ResizeHarness>

export default meta

type Story = StoryObj<typeof meta>

export const DynamicWidthResize = {
  args: {
    initialWidth: SmallWidth,
    resizable: true,
  },
  play: async ({ canvasElement }) => {
    await expectReportedWidth(canvasElement, SmallWidth)
    expectRenderedWidth(canvasElement, SmallWidth)

    const toggle = within(canvasElement).getByRole('button', { name: 'Toggle width' })

    await userEvent.click(toggle)
    await waitFor(() =>
      expect(getTarget(canvasElement).getBoundingClientRect().width).toBeGreaterThan(SmallWidth),
    )
    await expectReportedWidth(canvasElement, LargeWidth)
    expectRenderedWidth(canvasElement, LargeWidth)

    await userEvent.click(toggle)
    await waitFor(() =>
      expect(getTarget(canvasElement).getBoundingClientRect().width).toBeLessThan(LargeWidth),
    )
    await expectReportedWidth(canvasElement, SmallWidth)
    expectRenderedWidth(canvasElement, SmallWidth)
  },
  render: (args) => <ResizeHarness {...args} />,
} satisfies Story

export const InitialMeasurement = {
  args: {
    initialWidth: InitialWidth,
  },
  play: async ({ canvasElement }) => {
    // ResizeObserver's first callback reports the initial layout even though no
    // interaction has happened yet.
    await expectReportedWidth(canvasElement, InitialWidth)
    expectRenderedWidth(canvasElement, InitialWidth)
    expect(within(canvasElement).queryByRole('button', { name: 'Toggle width' })).toBeNull()
  },
  render: (args) => <ResizeHarness {...args} />,
} satisfies Story
