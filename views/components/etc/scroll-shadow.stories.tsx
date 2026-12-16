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

    await expectShadows(scroller, false, true)
    const farRight = scroller.scrollWidth - scroller.clientWidth
    scroller.scrollLeft = farRight
    await settleObservers()
    expect(scroller.scrollLeft).toBe(farRight)
    expect(scroller.scrollTop).toBe(0)
    await expectShadows(scroller, false, true)

    scroller.scrollTop = scroller.scrollHeight
    await expectShadows(scroller, true, false)
    scroller.scrollLeft = 0
    await settleObservers()
    expect(scroller.scrollTop).toBe(scroller.scrollHeight - scroller.clientHeight)
    await expectShadows(scroller, true, false)

    scroller.scrollTop = 0
    await expectShadows(scroller, false, true)
  },
  render: (args) => <ScrollerHarness>{args.children}</ScrollerHarness>,
} satisfies Story

const HiddenHarness = () => (
  <div style={{ display: 'flex', gap: 12 }}>
    <div data-testid="short-host">
      <Scroller>
        <Rows count={2} />
      </Scroller>
    </div>
    <div data-testid="long-host">
      <Scroller>
        <Rows count={24} />
      </Scroller>
    </div>
  </div>
)

const hostScroller = (canvasElement: HTMLElement, testId: string): HTMLElement => {
  const scroller = within(canvasElement).getByTestId(testId).firstElementChild
  if (!(scroller instanceof HTMLElement)) throw new Error('scroll shadow container not rendered')
  return scroller
}

/**
 * An inactive fleet deck skips its ship list with `content-visibility: hidden`. The sentinels
 * then report as not intersecting, which must not light the shadows on content that does not
 * overflow, nor lose the real state once the list is shown again.
 */
export const SkippedContentKeepsState = {
  play: async ({ canvasElement }) => {
    const short = hostScroller(canvasElement, 'short-host')
    const long = hostScroller(canvasElement, 'long-host')
    await expectShadows(short, false, false)
    await expectShadows(long, false, true)

    short.style.contentVisibility = 'hidden'
    long.style.contentVisibility = 'hidden'
    await settleObservers()
    await expectShadows(short, false, false)
    await expectShadows(long, false, true)

    short.style.contentVisibility = ''
    long.style.contentVisibility = ''
    await settleObservers()
    await expectShadows(short, false, false)
    await expectShadows(long, false, true)
  },
  render: () => <HiddenHarness />,
} satisfies Story
