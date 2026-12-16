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

// stands in for an inactive fleet deck, which skips its ship list with `content-visibility: hidden`
const SkipHost = styled.div`
  &[data-skip] > * {
    content-visibility: hidden;
  }
`

const SkipHarness = () => (
  <div style={{ display: 'flex', gap: 12 }}>
    <SkipHost data-testid="short-host">
      <Scroller>
        <Rows count={2} />
      </Scroller>
    </SkipHost>
    <SkipHost data-testid="long-host">
      <Scroller>
        <Rows count={24} />
      </Scroller>
    </SkipHost>
    <SkipHost data-skip="" data-testid="mounted-hidden-host">
      <Scroller>
        <Rows count={24} />
      </Scroller>
    </SkipHost>
    <SkipHost data-testid="grows-host">
      <Scroller>
        <Rows count={2} />
      </Scroller>
    </SkipHost>
  </div>
)

const skipHost = (canvasElement: HTMLElement, testId: string) => {
  const host = within(canvasElement).getByTestId(testId)
  const scroller = host.firstElementChild
  if (!(scroller instanceof HTMLElement)) throw new Error('scroll shadow container not rendered')
  return {
    scroller,
    setSkipped: (skipped: boolean) => host.toggleAttribute('data-skip', skipped),
  }
}

/**
 * A skipped scroller must not light its shadows (its sentinels report as not intersecting), and
 * must show the right ones once rendered again: the state it had before, or a fresh one when it
 * mounted skipped or its content changed meanwhile.
 */
export const SkippedContentKeepsState = {
  args: {
    children: null,
  },
  play: async ({ canvasElement }) => {
    const short = skipHost(canvasElement, 'short-host')
    const long = skipHost(canvasElement, 'long-host')
    const mountedHidden = skipHost(canvasElement, 'mounted-hidden-host')
    const grows = skipHost(canvasElement, 'grows-host')
    await expectShadows(short.scroller, false, false)
    await expectShadows(long.scroller, false, true)
    await expectShadows(grows.scroller, false, false)
    await settleObservers()
    await expectShadows(mountedHidden.scroller, false, false)

    for (const host of [short, long, grows]) host.setSkipped(true)
    // overflowing now, while nothing about it is rendered
    const lastRow = grows.scroller.children[grows.scroller.children.length - 2]
    for (let i = 0; i < 20; i++) lastRow.after(lastRow.cloneNode(true))
    await settleObservers()
    await expectShadows(short.scroller, false, false)
    await expectShadows(long.scroller, false, true)
    await expectShadows(grows.scroller, false, false)

    for (const host of [short, long, mountedHidden, grows]) host.setSkipped(false)
    await expectShadows(mountedHidden.scroller, false, true)
    await expectShadows(grows.scroller, false, true)
    await settleObservers()
    await expectShadows(short.scroller, false, false)
    await expectShadows(long.scroller, false, true)
  },
  render: () => <SkipHarness />,
} satisfies Story
