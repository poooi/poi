import type { Meta, StoryObj } from '@storybook/react-vite'

import React, { useEffect, useRef } from 'react'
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

const FocusableScroller = ({ children }: { children: React.ReactNode }) => {
  const wrapperRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const scroller = wrapperRef.current?.firstElementChild
    if (scroller instanceof HTMLElement) scroller.tabIndex = 0
  }, [])

  return (
    <div ref={wrapperRef}>
      <Scroller>{children}</Scroller>
    </div>
  )
}

const Rows = ({ count }: { count: number }) => (
  <>
    {Array.from({ length: count }, (_, index) => (
      <Row key={index}>Resource row {index + 1}</Row>
    ))}
  </>
)

const meta = {
  component: ScrollShadow,
  parameters: {
    layout: 'centered',
  },
  title: 'Foundation/ScrollShadow',
} satisfies Meta<typeof ScrollShadow>

export default meta

type Story = StoryObj<typeof meta>

export const Default = {
  args: {
    children: <Rows count={24} />,
  },
  render: (args) => <FocusableScroller>{args.children}</FocusableScroller>,
} satisfies Story

export const ShortContent = {
  args: {
    children: <Rows count={2} />,
  },
  render: (args) => <FocusableScroller>{args.children}</FocusableScroller>,
} satisfies Story

export const Empty = {
  args: {
    children: <div />,
  },
  render: (args) => <FocusableScroller>{args.children}</FocusableScroller>,
} satisfies Story
