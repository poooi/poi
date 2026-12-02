import type { Meta, StoryObj } from '@storybook/react-vite'

import React from 'react'
import { expect } from 'storybook/test'
import { styled } from 'styled-components'

import { FleetMark } from './fleet-mark'

const Row = styled.div`
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 32px;
`

const Item = styled.div`
  align-items: center;
  display: flex;
  flex-direction: column;
  gap: 8px;
`

const Caption = styled.span`
  font-size: 12px;
`

const meta = {
  component: FleetMark,
  parameters: {
    layout: 'centered',
  },
  title: 'Foundation/FleetMark',
} satisfies Meta<typeof FleetMark>

export default meta

type Story = StoryObj<typeof meta>

export const AllFleets = {
  args: {
    fleetId: 1,
  },
  play: async ({ canvasElement }) => {
    const marks = Array.from(canvasElement.querySelectorAll('svg'))
    expect(marks).toHaveLength(4)

    for (const [index, mark] of marks.entries()) {
      const fleetId = index + 1
      expect(mark.getAttribute('viewBox')).toBe('0 0 272 240')
      expect(mark.getAttribute('role')).toBe('img')
      expect(mark.getAttribute('aria-label')).toBe(String(fleetId))

      const paths = mark.querySelectorAll('path')
      expect(paths.length).toBeGreaterThanOrEqual(2)
      // The teal backing and the cream numeral are both painted.
      const fills = new Set(Array.from(paths, (path) => path.getAttribute('fill')))
      expect(fills).toEqual(new Set(['#3db3b0', '#fff9f5']))
    }

    // Fleet 4 is drawn with an extra teal path for the closed loop of the 4.
    expect(marks[3].querySelectorAll('path')).toHaveLength(3)
  },
  render: () => (
    <Row>
      {[1, 2, 3, 4].map((fleetId) => (
        <Item key={fleetId}>
          <FleetMark fleetId={fleetId} height="64px" />
          <Caption>Fleet {fleetId}</Caption>
        </Item>
      ))}
    </Row>
  ),
} satisfies Story

export const CustomSizes = {
  args: {
    fleetId: 1,
  },
  play: async ({ canvasElement }) => {
    const marks = Array.from(canvasElement.querySelectorAll('svg'))
    expect(marks).toHaveLength(3)
    expect(marks[0].getAttribute('height')).toBe('1em')
    expect(marks[1].getAttribute('height')).toBe('24px')
    expect(marks[2].getAttribute('height')).toBe('48px')

    // The height prop is also the rendered CSS height, not just an SVG
    // attribute, so the marks scale with their surroundings.
    expect(getComputedStyle(marks[0]).height).toBe(getComputedStyle(marks[0]).fontSize)
    expect(getComputedStyle(marks[1]).height).toBe('24px')
    expect(getComputedStyle(marks[2]).height).toBe('48px')
  },
  render: () => (
    <Row>
      <FleetMark fleetId={1} />
      <FleetMark fleetId={2} height="24px" />
      <FleetMark fleetId={3} height="48px" />
    </Row>
  ),
} satisfies Story

export const UnknownFleetFallback = {
  args: {
    fleetId: 7,
  },
  play: async ({ canvasElement }) => {
    expect(canvasElement.querySelector('svg')).toBeNull()
    expect(canvasElement.textContent).toBe('7')
  },
} satisfies Story
