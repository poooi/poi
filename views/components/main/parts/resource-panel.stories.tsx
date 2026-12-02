import type { Meta, StoryObj } from '@storybook/react-vite'

import React from 'react'
import { expect, waitFor } from 'storybook/test'
import { styled } from 'styled-components'
import { getStore } from 'views/create-store'

import { createPresetPortState } from '../../../../.storybook/fixtures/presets'
import { ResourcePanel } from './resource-panel'

const Frame = styled.div<{ $width: number }>`
  height: 260px;
  width: ${({ $width }) => $width}px;
`

// The preset fixture's home-port resources, kept in the panel's wire order.
const STANDARD_RESOURCES = [12000, 18000, 24000, 30000, 2800, 2800, 3000, 2800]

// With admiral level 120 the natural regeneration cap is 750 + 120 * 250 =
// 30750. Fuel and ammo are below it (glow); steel and bauxite are above it
// (no glow). The last four resources are outside the regenerating subset.
const LOW_CAP_RESOURCES = [500, 800, 40000, 50000, 3000, 3000, 3000, 3000]

const standardPortState = createPresetPortState({ info: { resources: STANDARD_RESOURCES } })
const lowCapPortState = createPresetPortState({
  info: { basic: { api_level: 120 }, resources: LOW_CAP_RESOURCES },
})
// The real logged-out state has no admiral level. Keep populated resources in
// the fixture so the story fails if the panel ever shows them while logged out.
const loggedOutPortState = createPresetPortState({
  info: { basic: { api_level: 0 }, resources: STANDARD_RESOURCES },
})

const getContainers = (canvasElement: HTMLElement) =>
  Array.from(canvasElement.querySelectorAll<HTMLElement>('.material-container'))

const getRowCounts = (containers: HTMLElement[]) => {
  const rows = new Map<number, number>()
  for (const container of containers) {
    const top = Math.round(container.getBoundingClientRect().top)
    rows.set(top, (rows.get(top) ?? 0) + 1)
  }
  return Array.from(rows.values())
}

/**
 * Wait for the real ResizeSensor to apply the breakpoint, then read the
 * rendered geometry. Counting rows from getBoundingClientRect proves the grid
 * actually lays out at the expected column count rather than only checking a
 * CSS value.
 */
const expectColumns = async (canvasElement: HTMLElement, columns: number) => {
  await waitFor(() => {
    const containers = getContainers(canvasElement)
    expect(containers).toHaveLength(8)

    const rows = getRowCounts(containers)
    expect(rows).toHaveLength(8 / columns)
    for (const row of rows) {
      expect(row).toBe(columns)
    }
  })
}

const expectImagesLoaded = async (canvasElement: HTMLElement) => {
  const images = Array.from(canvasElement.querySelectorAll<HTMLImageElement>('.material-icon'))
  expect(images).toHaveLength(8)

  for (const image of images) {
    expect(image.src.startsWith('file:')).toBe(false)
    await waitFor(() => {
      expect(image.complete).toBe(true)
      expect(image.naturalWidth).toBeGreaterThan(0)
    })
  }
}

const materialIdOf = (image: HTMLImageElement) => {
  const match = /\/(\d+)\.(?:svg|png)$/.exec(image.src)
  return match ? Number(match[1]) : Number.NaN
}

const readResourceValues = (canvasElement: HTMLElement) => {
  const values = new Map<number, string>()
  for (const container of getContainers(canvasElement)) {
    const image = container.querySelector<HTMLImageElement>('.material-icon')
    const amount = container.querySelector('.material-amount')?.textContent?.trim()
    if (!image || amount === undefined) continue
    values.set(materialIdOf(image), amount)
  }
  return values
}

const expectResourceValues = (canvasElement: HTMLElement, resources: number[]) => {
  const values = readResourceValues(canvasElement)
  for (const [index, resource] of resources.entries()) {
    // The panel prints the raw number: no locale grouping or abbreviation.
    expect(values.get(index + 1)).toBe(String(resource))
  }
}

const getGlowFilter = (canvasElement: HTMLElement, materialId: number) => {
  const container = getContainers(canvasElement).find((candidate) => {
    const image = candidate.querySelector<HTMLImageElement>('.material-icon')
    return image ? materialIdOf(image) === materialId : false
  })
  expect(container).toBeInstanceOf(HTMLElement)
  if (!(container instanceof HTMLElement)) return ''

  const image = container.querySelector<HTMLImageElement>('.material-icon')
  expect(image).toBeInstanceOf(HTMLImageElement)
  if (!(image instanceof HTMLImageElement)) return ''

  return getComputedStyle(image).filter
}

const meta = {
  args: {
    editable: false,
  },
  component: ResourcePanel,
  parameters: {
    a11y: {
      // Production MaterialIcon renders decorative resource images without alt text.
      // Tracked in poi#2750.
      test: 'todo',
    },
    layout: 'centered',
    portState: standardPortState,
  },
  title: 'Main/ResourcePanel',
} satisfies Meta<typeof ResourcePanel>

export default meta

type Story = StoryObj<typeof meta>

export const StandardFourCols = {
  play: async ({ canvasElement }) => {
    await expectColumns(canvasElement, 4)
    await expectImagesLoaded(canvasElement)
    expectResourceValues(canvasElement, STANDARD_RESOURCES)
  },
  render: (args) => (
    <Frame $width={450}>
      <ResourcePanel {...args} />
    </Frame>
  ),
} satisfies Story

export const NarrowTwoCols = {
  play: async ({ canvasElement }) => {
    await expectColumns(canvasElement, 2)
    await expectImagesLoaded(canvasElement)
    expectResourceValues(canvasElement, STANDARD_RESOURCES)
  },
  render: (args) => (
    <Frame $width={240}>
      <ResourcePanel {...args} />
    </Frame>
  ),
} satisfies Story

export const UltraNarrowOneCol = {
  play: async ({ canvasElement }) => {
    await expectColumns(canvasElement, 1)
    await expectImagesLoaded(canvasElement)
    expectResourceValues(canvasElement, STANDARD_RESOURCES)
  },
  render: (args) => (
    <Frame $width={120}>
      <ResourcePanel {...args} />
    </Frame>
  ),
} satisfies Story

export const WideEightCols = {
  play: async ({ canvasElement }) => {
    await expectColumns(canvasElement, 8)
    await expectImagesLoaded(canvasElement)
    expectResourceValues(canvasElement, STANDARD_RESOURCES)
  },
  render: (args) => (
    <Frame $width={760}>
      <ResourcePanel {...args} />
    </Frame>
  ),
} satisfies Story

export const LowAndCapHighlight = {
  parameters: {
    portState: lowCapPortState,
  },
  play: async ({ canvasElement }) => {
    await expectColumns(canvasElement, 4)
    await expectImagesLoaded(canvasElement)
    expectResourceValues(canvasElement, LOW_CAP_RESOURCES)

    // Fuel and ammo are below the natural regeneration cap; steel and bauxite
    // are above it. Only the below-cap pair gets the production glow filter.
    expect(getGlowFilter(canvasElement, 1)).not.toBe('none')
    expect(getGlowFilter(canvasElement, 2)).not.toBe('none')
    expect(getGlowFilter(canvasElement, 3)).toBe('none')
    expect(getGlowFilter(canvasElement, 4)).toBe('none')
  },
  render: (args) => (
    <Frame $width={450}>
      <ResourcePanel {...args} />
    </Frame>
  ),
} satisfies Story

export const NotLoggedIn = {
  parameters: {
    portState: loggedOutPortState,
  },
  play: async ({ canvasElement }) => {
    expect(getStore('info.basic.api_level')).toBe(0)
    await expectColumns(canvasElement, 4)
    await expectImagesLoaded(canvasElement)

    const amounts = Array.from(canvasElement.querySelectorAll('.material-amount'))
    expect(amounts).toHaveLength(8)
    for (const amount of amounts) {
      expect(amount.textContent?.trim()).toBe('??')
    }
  },
  render: (args) => (
    <Frame $width={450}>
      <ResourcePanel {...args} />
    </Frame>
  ),
} satisfies Story

export const Editable = {
  args: {
    editable: true,
  },
  play: async ({ canvasElement }) => {
    const card = canvasElement.querySelector('.bp6-card')
    expect(card).toBeInstanceOf(HTMLElement)
    expect(card).toHaveClass('bp6-interactive')
    expect(card).toHaveClass('bp6-elevation-2')

    await expectColumns(canvasElement, 4)
    await expectImagesLoaded(canvasElement)
    expectResourceValues(canvasElement, STANDARD_RESOURCES)
  },
  render: (args) => (
    <Frame $width={450}>
      <ResourcePanel {...args} />
    </Frame>
  ),
} satisfies Story
