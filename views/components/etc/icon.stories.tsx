import type { Meta, StoryObj } from '@storybook/react-vite'

import React from 'react'
import { expect, waitFor } from 'storybook/test'
import { styled } from 'styled-components'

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

const MATERIAL_IDS = [1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12]
const SLOTITEM_IDS = [1, 2, 3, 6, 7, 8, 16, 17, 18, 21, 22, 37]

const expectAllImagesLoaded = async (canvasElement: HTMLElement) => {
  const images = Array.from(canvasElement.querySelectorAll('img'))
  expect(images.length).toBeGreaterThan(0)

  for (const image of images) {
    expect(image.src.startsWith('file:')).toBe(false)
    await waitFor(() => expect(image.naturalWidth).toBeGreaterThan(0))
  }
}

const meta = {
  parameters: {
    layout: 'centered',
  },
  title: 'Foundation/Icons',
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

export const MaterialIconsGallery = {
  play: async ({ canvasElement }) => {
    await expectAllImagesLoaded(canvasElement)
  },
  render: () => (
    <Gallery>
      {MATERIAL_IDS.map((id) => (
        <Item key={id}>
          <MaterialIcon materialId={id} alt={`material ${id}`} />
          <span>Material {id}</span>
        </Item>
      ))}
    </Gallery>
  ),
} satisfies Story

export const SlotitemIconsGallery = {
  play: async ({ canvasElement }) => {
    await expectAllImagesLoaded(canvasElement)
  },
  render: () => (
    <Gallery>
      {SLOTITEM_IDS.map((id) => (
        <Item key={id}>
          <SlotitemIcon slotitemId={id} alt={`slotitem ${id}`} />
          <span>Slotitem {id}</span>
        </Item>
      ))}
    </Gallery>
  ),
} satisfies Story
