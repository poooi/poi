import type { Meta, StoryObj } from '@storybook/react-vite'

import React, { useEffect, useRef } from 'react'
import { expect, waitFor, within } from 'storybook/test'
import { styled } from 'styled-components'

import ScrollShadow from './scroll-shadow'

const Scroller = styled(ScrollShadow)`
  height: 220px;
  overflow: auto;
  width: 320px;
`

const Row = styled.div`
  background: #fff;
  border-bottom: 1px solid rgb(127 127 127 / 0.25);
  color: #1f2937;
  padding: 10px 12px;

  .bp6-dark & {
    background: #1f2937;
    color: #f1f5f9;
  }
`

const WideRow = styled(Row)`
  min-width: 720px;
`

const ScrollerHarness = ({ children }: { children: React.ReactNode }) => {
  const wrapperRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const scroller = wrapperRef.current?.firstElementChild
    if (scroller instanceof HTMLElement) scroller.tabIndex = 0
  }, [])

  return (
    <div data-testid="scroll-shadow-host" ref={wrapperRef}>
      <Scroller>{children}</Scroller>
    </div>
  )
}

const Rows = ({ count, wide = false }: { count: number; wide?: boolean }) => {
  const RowComponent = wide ? WideRow : Row
  return (
    <>
      {Array.from({ length: count }, (_, index) => (
        <RowComponent key={index}>
          {wide ? 'Wide resource row' : 'Resource row'} {index + 1}
        </RowComponent>
      ))}
    </>
  )
}

const HORIZONTAL_SCROLL_STEP = 40

const getScroller = (canvasElement: HTMLElement): HTMLElement => {
  const host = within(canvasElement).getByTestId('scroll-shadow-host')
  const scroller = host.firstElementChild
  expect(scroller).toBeInstanceOf(HTMLElement)
  if (!(scroller instanceof HTMLElement)) throw new Error('scroll shadow container not rendered')
  return scroller
}

const hasTopShadow = (scroller: HTMLElement): boolean =>
  getComputedStyle(scroller).boxShadow.includes('0px 18px 15px -20px')

const hasBottomShadow = (scroller: HTMLElement): boolean =>
  getComputedStyle(scroller).boxShadow.includes('0px -18px 15px -20px')

const expectShadows = async (
  scroller: HTMLElement,
  top: boolean,
  bottom: boolean,
): Promise<void> => {
  await waitFor(() => {
    expect(hasTopShadow(scroller)).toBe(top)
    expect(hasBottomShadow(scroller)).toBe(bottom)
  })
}

const settleObservers = async (): Promise<void> => {
  // IntersectionObserver delivery and the 0.3s+0.1s shadow transition both run
  // outside the assertion frame. Short content never changes state, so there is
  // no target attribute to wait on before checking that no shadow appeared.
  await new Promise<void>((resolve) => setTimeout(resolve, 500))
}

const meta = {
  component: ScrollShadow,
  parameters: {
    layout: 'centered',
  },
  title: 'Foundation/ScrollShadow',
} satisfies Meta<typeof ScrollShadow>

export default meta

type Story = StoryObj<typeof meta>

export const ScrollableOverflow = {
  args: {
    children: <Rows count={24} />,
  },
  play: async ({ canvasElement }) => {
    const scroller = getScroller(canvasElement)
    expect(scroller.scrollHeight).toBeGreaterThan(scroller.clientHeight)

    // At the top only the bottom edge is clipped. Scrolling to the bottom flips
    // both indicators, and a middle position shows both at once.
    await expectShadows(scroller, false, true)

    scroller.scrollTop = scroller.scrollHeight
    await expectShadows(scroller, true, false)

    scroller.scrollTop = (scroller.scrollHeight - scroller.clientHeight) / 2
    await expectShadows(scroller, true, true)

    scroller.scrollTop = 0
    await expectShadows(scroller, false, true)
  },
  render: (args) => <ScrollerHarness>{args.children}</ScrollerHarness>,
} satisfies Story

export const ShortContentNoShadow = {
  args: {
    children: <Rows count={2} />,
  },
  play: async ({ canvasElement }) => {
    const scroller = getScroller(canvasElement)
    expect(scroller.scrollHeight).toBeLessThanOrEqual(scroller.clientHeight)
    expect(scroller.scrollWidth).toBeLessThanOrEqual(scroller.clientWidth)

    // Scrolling cannot move short content, so neither sentinel ever leaves the
    // viewport and no shadow is painted.
    scroller.scrollTop = 100
    scroller.scrollLeft = 100
    await settleObservers()
    await expectShadows(scroller, false, false)
  },
  render: (args) => <ScrollerHarness>{args.children}</ScrollerHarness>,
} satisfies Story

export const HorizontalOverflow = {
  args: {
    children: <Rows count={24} wide />,
  },
  play: async ({ canvasElement }) => {
    const scroller = getScroller(canvasElement)
    expect(scroller.scrollWidth).toBeGreaterThan(scroller.clientWidth)
    expect(scroller.scrollHeight).toBeGreaterThan(scroller.clientHeight)

    // Horizontal scrolling is intentionally not shadowed; it must not disturb
    // the vertical top/bottom indicators. Keep the offset inside the sentinel
    // span: the production sentinels are only as wide as the scrollport, so
    // moving them fully out of view would itself look like a vertical edge.
    scroller.scrollLeft = HORIZONTAL_SCROLL_STEP
    await waitFor(() => expect(scroller.scrollLeft).toBeGreaterThan(0))
    await expectShadows(scroller, false, true)

    scroller.scrollTop = scroller.scrollHeight
    await expectShadows(scroller, true, false)

    scroller.scrollTop = 0
    await expectShadows(scroller, false, true)
  },
  render: (args) => <ScrollerHarness>{args.children}</ScrollerHarness>,
} satisfies Story
