import type { Meta, StoryObj } from '@storybook/react-vite'

import React from 'react'
import { expect, waitFor } from 'storybook/test'
import { styled } from 'styled-components'
import { config } from 'views/env'

import { MaterialIcon, SlotitemIcon } from './icon'

const Gallery = styled.div`
  display: grid;
  gap: 12px;
  grid-template-columns: repeat(auto-fill, minmax(96px, 1fr));
  max-width: 720px;
`

const Item = styled.div`
  align-items: center;
  background: #fff;
  color: #1f2937;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px;

  .bp6-dark & {
    background: #1f2937;
    color: #f1f5f9;
  }

  img {
    height: 40px;
    width: 40px;
  }
`

// The eight home-port resources (fuel, ammo, steel, bauxite, buckets, dev
// materials, screws, and the eighth slot used by the port response), plus the
// other material artwork that is present in the real asset set.
const MATERIAL_IDS = [1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12]

// A spread of real equipment icon ids that exercise the bundled vector set:
// guns, torpedoes, planes, radars, sonars, and depth charges.
const SLOTITEM_IDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 16, 17, 18, 21, 22, 37]

const expectIconSet = async (
  setting: 'poi.appearance.equipmentIcons' | 'poi.appearance.resourceIcons',
  value: 'game' | 'classic' | 'reconstructed',
) => {
  await waitFor(() => expect(config.get(setting)).toBe(value))
}

const expectAllImagesLoaded = async (canvasElement: HTMLElement, expectedCount: number) => {
  const images = Array.from(canvasElement.querySelectorAll('img'))
  expect(images).toHaveLength(expectedCount)

  for (const image of images) {
    expect(image.src.startsWith('file:')).toBe(false)
    await waitFor(() => {
      expect(image.complete).toBe(true)
      expect(image.naturalWidth).toBeGreaterThan(0)
    })
  }
}

const materialItems = () =>
  MATERIAL_IDS.map((id) => (
    <Item key={`material-${id}`}>
      <MaterialIcon materialId={id} alt={`material ${id}`} />
      <span>Material {id}</span>
    </Item>
  ))

const slotitemItems = () =>
  SLOTITEM_IDS.map((id) => (
    <Item key={`slotitem-${id}`}>
      <SlotitemIcon slotitemId={id} alt={`slotitem ${id}`} />
      <span>Slotitem {id}</span>
    </Item>
  ))

const materialGallery = () => <Gallery>{materialItems()}</Gallery>

const slotitemGallery = () => <Gallery>{slotitemItems()}</Gallery>

const meta = {
  parameters: {
    layout: 'centered',
  },
  title: 'Foundation/Icons',
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

export const MaterialIconsAll = {
  globals: { iconSet: 'reconstructed' },
  play: async ({ canvasElement }) => {
    await expectIconSet('poi.appearance.resourceIcons', 'reconstructed')
    await expectAllImagesLoaded(canvasElement, MATERIAL_IDS.length)

    const images = Array.from(canvasElement.querySelectorAll<HTMLImageElement>('img'))
    for (const image of images) {
      expect(image.src).toContain('/assets/svg/reconstructed/material/')
      expect(image.className.split(' ')).toContain('svg')
    }
  },
  render: materialGallery,
} satisfies Story

export const SlotitemIconsGallery = {
  globals: { iconSet: 'reconstructed' },
  play: async ({ canvasElement }) => {
    await expectIconSet('poi.appearance.equipmentIcons', 'reconstructed')
    await expectAllImagesLoaded(canvasElement, SLOTITEM_IDS.length)

    const images = Array.from(canvasElement.querySelectorAll<HTMLImageElement>('img'))
    for (const image of images) {
      expect(image.src).toContain('/assets/svg/reconstructed/slotitem/')
      expect(image.className.split(' ')).toContain('reconstructed')
    }
  },
  render: slotitemGallery,
} satisfies Story

export const ReconstructedSet = {
  globals: { iconSet: 'reconstructed' },
  play: async ({ canvasElement }) => {
    await expectIconSet('poi.appearance.equipmentIcons', 'reconstructed')
    await expectIconSet('poi.appearance.resourceIcons', 'reconstructed')
    await expectAllImagesLoaded(canvasElement, MATERIAL_IDS.length + SLOTITEM_IDS.length)

    const materialImages = Array.from(
      canvasElement.querySelectorAll<HTMLImageElement>('img[alt^="material "]'),
    )
    expect(materialImages).toHaveLength(MATERIAL_IDS.length)
    for (const image of materialImages) {
      // MaterialIcon intentionally omits the equipment-only reconstructed class;
      // the vector directory is the observable signal for resource icons.
      expect(image.src).toContain('/assets/svg/reconstructed/material/')
    }

    const slotitemImages = Array.from(
      canvasElement.querySelectorAll<HTMLImageElement>('img[alt^="slotitem "]'),
    )
    expect(slotitemImages).toHaveLength(SLOTITEM_IDS.length)
    for (const image of slotitemImages) {
      expect(image.src).toContain('/assets/svg/reconstructed/slotitem/')
      expect(image.className.split(' ')).toContain('reconstructed')
    }
  },
  render: () => (
    <Gallery>
      {materialItems()}
      {slotitemItems()}
    </Gallery>
  ),
} satisfies Story

export const GameFallbackSet = {
  globals: { iconSet: 'game' },
  play: async ({ canvasElement }) => {
    await expectIconSet('poi.appearance.equipmentIcons', 'game')
    await expectIconSet('poi.appearance.resourceIcons', 'game')
    await expectAllImagesLoaded(canvasElement, MATERIAL_IDS.length + SLOTITEM_IDS.length)

    const materialImages = Array.from(
      canvasElement.querySelectorAll<HTMLImageElement>('img[alt^="material "]'),
    )
    expect(materialImages).toHaveLength(MATERIAL_IDS.length)
    for (const image of materialImages) {
      expect(image.src).toContain('/assets/img/material/')
      expect(image.src).not.toContain('/assets/svg/')
      expect(image.className.split(' ')).toContain('png')
    }

    const slotitemImages = Array.from(
      canvasElement.querySelectorAll<HTMLImageElement>('img[alt^="slotitem "]'),
    )
    expect(slotitemImages).toHaveLength(SLOTITEM_IDS.length)
    for (const image of slotitemImages) {
      expect(image.src).toContain('/assets/img/slotitem/')
      expect(image.src).not.toContain('/assets/svg/')
      expect(image.className.split(' ')).toContain('png')
    }
  },
  render: () => (
    <Gallery>
      {materialItems()}
      {slotitemItems()}
    </Gallery>
  ),
} satisfies Story

export const MissingIconFallback = {
  globals: { iconSet: 'reconstructed' },
  play: async ({ canvasElement }) => {
    await expectIconSet('poi.appearance.equipmentIcons', 'reconstructed')
    await expectAllImagesLoaded(canvasElement, 2)

    const images = Array.from(canvasElement.querySelectorAll<HTMLImageElement>('img'))
    for (const image of images) {
      // Missing equipment ids fall back to the real bundled placeholder, not a
      // broken image or a synthetic story-only replacement.
      expect(new URL(image.src).pathname).toMatch(/\/assets\/img\/slotitem\/-1\.png$/)
      expect(image.className.split(' ')).toContain('png')
    }
  },
  render: () => (
    <Gallery>
      {[-1, 999].map((id) => (
        <Item key={id}>
          <SlotitemIcon slotitemId={id} alt={`missing slotitem ${id}`} />
          <span>Slotitem {id}</span>
        </Item>
      ))}
    </Gallery>
  ),
} satisfies Story
