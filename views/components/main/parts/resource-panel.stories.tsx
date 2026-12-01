import type { Meta, StoryObj } from '@storybook/react-vite'

import React from 'react'
import { styled } from 'styled-components'

import { createPresetPortState } from '../../../../.storybook/fixtures/presets'
import { ResourcePanel } from './resource-panel'

const Frame = styled.div<{ width: number }>`
  height: 260px;
  width: ${({ width }) => width}px;
`

const meta = {
  args: {
    editable: false,
  },
  component: ResourcePanel,
  parameters: {
    layout: 'centered',
    portState: createPresetPortState(),
  },
  title: 'Main/ResourcePanel',
} satisfies Meta<typeof ResourcePanel>

export default meta

type Story = StoryObj<typeof meta>

export const Default = {
  parameters: {
    a11y: {
      // Production MaterialIcon renders decorative resource images without alt text.
      // Tracked in poi#2750.
      test: 'todo',
    },
  },
  render: (args) => (
    <Frame width={620}>
      <ResourcePanel {...args} />
    </Frame>
  ),
} satisfies Story

export const Compact = {
  parameters: {
    a11y: {
      // Production MaterialIcon renders decorative resource images without alt text.
      // Tracked in poi#2750.
      test: 'todo',
    },
  },
  render: (args) => (
    <Frame width={130}>
      <ResourcePanel {...args} />
    </Frame>
  ),
} satisfies Story

export const Wide = {
  parameters: {
    a11y: {
      // Production MaterialIcon renders decorative resource images without alt text.
      // Tracked in poi#2750.
      test: 'todo',
    },
  },
  render: (args) => (
    <Frame width={900}>
      <ResourcePanel {...args} />
    </Frame>
  ),
} satisfies Story

export const NotLoggedIn = {
  parameters: {
    a11y: {
      // Production MaterialIcon renders decorative resource images without alt text.
      // Tracked in poi#2750.
      test: 'todo',
    },
    portState: createPresetPortState({ info: { basic: { api_level: -1 } } }),
  },
  render: (args) => (
    <Frame width={620}>
      <ResourcePanel {...args} />
    </Frame>
  ),
} satisfies Story

export const Editable = {
  args: {
    editable: true,
  },
  parameters: {
    a11y: {
      // Production MaterialIcon renders decorative resource images without alt text.
      // Tracked in poi#2750.
      test: 'todo',
    },
  },
  render: (args) => (
    <Frame width={620}>
      <ResourcePanel {...args} />
    </Frame>
  ),
} satisfies Story
