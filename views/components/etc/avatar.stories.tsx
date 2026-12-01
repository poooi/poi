import type { Meta, StoryObj } from '@storybook/react-vite'

import React from 'react'
import { expect, waitFor } from 'storybook/test'
import { styled } from 'styled-components'

import { createMockShip } from '../../../.storybook/fixtures/builders'
import { MOCK_EQUIP_IDS, MOCK_SHIP_IDS } from '../../../.storybook/fixtures/master-data'
import { createPresetPortState } from '../../../.storybook/fixtures/presets'
import { Avatar } from './avatar'

// Two extra master-data ships so the gallery can show the low-rarity gradient
// and the foreign-ship star motif, which the shared roster does not contain.
const rarityPortState = createPresetPortState({
  const: {
    $ships: {
      998: createMockShip({
        api_backs: 3,
        api_ctype: 1,
        api_id: 998,
        api_name: '睦月',
        api_stype: 2,
        api_yomi: 'むつき',
      }),
      999: createMockShip({
        api_backs: 8,
        api_ctype: 71,
        api_id: 999,
        api_name: 'Gangut',
        api_stype: 8,
        api_yomi: 'гангут',
      }),
    },
  },
})

const Gallery = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 24px;
`

const Item = styled.div`
  align-items: center;
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 190px;
`

const Caption = styled.span`
  font-size: 12px;
  text-align: center;
`

interface ShipSample {
  mstId: number
  caption: string
}

const SHIP_SAMPLES: ShipSample[] = [
  { caption: 'C rarity (rank 3)', mstId: 998 },
  { caption: 'R rarity (rank 5)', mstId: MOCK_SHIP_IDS.i19Kai },
  { caption: 'SR rarity (rank 6)', mstId: MOCK_SHIP_IDS.fubukiKaiNi },
  { caption: 'Holo rarity (rank 7)', mstId: MOCK_SHIP_IDS.akizukiKai },
  { caption: 'Rainbow rarity (rank 8)', mstId: MOCK_SHIP_IDS.akagiKaiNi },
  { caption: 'Foreign rainbow (stars)', mstId: 999 },
]

const EQUIP_SAMPLES: { caption: string; mstId: number; rank?: number }[] = [
  { caption: 'Equipment (rank 5)', mstId: MOCK_EQUIP_IDS.fighter, rank: 5 },
  { caption: 'Equipment (rank 1)', mstId: MOCK_EQUIP_IDS.apShell, rank: 1 },
  { caption: 'Equipment (master rare)', mstId: MOCK_EQUIP_IDS.haMountAafd },
]

const getAvatar = (canvasElement: HTMLElement, mstId: number): HTMLElement => {
  const avatar = canvasElement.querySelector(`[data-master-id="${mstId}"]`)
  expect(avatar).toBeInstanceOf(HTMLElement)
  if (!(avatar instanceof HTMLElement)) throw new Error(`avatar ${mstId} not rendered`)
  return avatar
}

const meta = {
  component: Avatar,
  parameters: {
    layout: 'centered',
    portState: rarityPortState,
  },
  title: 'Foundation/Avatar',
} satisfies Meta<typeof Avatar>

export default meta

type Story = StoryObj<typeof meta>

export const RarityBackgrounds = {
  parameters: {
    a11y: {
      // Production Avatar renders the portrait as a decorative <img> without
      // alt text (axe image-alt). Tracked in poi#2753.
      test: 'todo',
    },
  },
  play: async ({ canvasElement }) => {
    const backgrounds = new Set<string>()

    for (const { mstId } of SHIP_SAMPLES) {
      const avatar = getAvatar(canvasElement, mstId)
      const image = avatar.querySelector('img.ship-avatar')
      const background = avatar.querySelector('.ship-avatar-bg')

      expect(image).toBeInstanceOf(HTMLImageElement)
      if (!(image instanceof HTMLImageElement)) return
      expect(image.src.startsWith('file:')).toBe(false)
      await waitFor(() => expect(image.naturalWidth).toBeGreaterThan(0))

      expect(background).toBeInstanceOf(HTMLElement)
      if (!(background instanceof HTMLElement)) return
      const backgroundImage = getComputedStyle(background).backgroundImage
      expect(backgroundImage).not.toBe('none')
      backgrounds.add(backgroundImage)
    }

    // Every rarity tier paints a different gradient.
    expect(backgrounds.size).toBeGreaterThanOrEqual(5)

    expect(getAvatar(canvasElement, 998).querySelector('.ship-avatar-bg-nr')).not.toBeNull()
    expect(
      getAvatar(canvasElement, MOCK_SHIP_IDS.fubukiKaiNi).querySelector('.ship-avatar-bg-sr'),
    ).not.toBeNull()
  },
  render: () => (
    <Gallery>
      {SHIP_SAMPLES.map(({ caption, mstId }) => (
        <Item key={mstId}>
          <Avatar height={96} mstId={mstId} />
          <Caption>{caption}</Caption>
        </Item>
      ))}
    </Gallery>
  ),
} satisfies Story

export const DamagedAndFullArt = {
  parameters: {
    a11y: {
      // Same production image-alt issue as RarityBackgrounds (poi#2753).
      test: 'todo',
    },
  },
  play: async ({ canvasElement }) => {
    const healthy = getAvatar(canvasElement, MOCK_SHIP_IDS.yamatoKaiNi)
    const damaged = canvasElement.querySelector(
      `[data-master-id="${MOCK_SHIP_IDS.yamatoKaiNi}"][data-damaged="true"]`,
    )
    expect(damaged).toBeInstanceOf(HTMLElement)
    if (!(damaged instanceof HTMLElement)) return
    expect(healthy.getAttribute('data-damaged')).toBe('false')

    const healthyImage = healthy.querySelector('img.ship-avatar')
    const damagedImage = damaged.querySelector('img.ship-avatar')
    expect(healthyImage).toBeInstanceOf(HTMLImageElement)
    expect(damagedImage).toBeInstanceOf(HTMLImageElement)
    if (
      !(healthyImage instanceof HTMLImageElement) ||
      !(damagedImage instanceof HTMLImageElement)
    ) {
      return
    }

    // The shimmed ship-art source keeps the damaged variant distinct, so the
    // two portraits are not accidentally the same placeholder.
    expect(healthyImage.src).not.toBe(damagedImage.src)
    await waitFor(() => expect(damagedImage.naturalWidth).toBeGreaterThan(0))
  },
  render: () => (
    <Gallery>
      <Item>
        <Avatar height={121} mstId={MOCK_SHIP_IDS.yamatoKaiNi} />
        <Caption>Undamaged</Caption>
      </Item>
      <Item>
        <Avatar height={121} isDamaged mstId={MOCK_SHIP_IDS.yamatoKaiNi} />
        <Caption>Damaged</Caption>
      </Item>
      <Item>
        <Avatar height={121} mstId={MOCK_SHIP_IDS.yamatoKaiNi} showFullImg useFixedWidth={false} />
        <Caption>Full art, no fixed width</Caption>
      </Item>
    </Gallery>
  ),
} satisfies Story

export const EquipmentAvatars = {
  parameters: {
    a11y: {
      // Same production image-alt issue as RarityBackgrounds (poi#2753).
      test: 'todo',
    },
  },
  play: async ({ canvasElement }) => {
    const images = canvasElement.querySelectorAll('img.equip-avatar')
    expect(images).toHaveLength(EQUIP_SAMPLES.length)

    for (const image of images) {
      expect(image).toBeInstanceOf(HTMLImageElement)
      if (!(image instanceof HTMLImageElement)) return
      expect(image.src.startsWith('file:')).toBe(false)
      await waitFor(() => expect(image.naturalWidth).toBeGreaterThan(0))
    }

    expect(canvasElement.querySelectorAll('.equip-avatar-bg')).toHaveLength(EQUIP_SAMPLES.length)
  },
  render: () => (
    <Gallery>
      {EQUIP_SAMPLES.map(({ caption, mstId, rank }) => (
        <Item key={mstId}>
          <Avatar height={96} mstId={mstId} rank={rank} type="equip" />
          <Caption>{caption}</Caption>
        </Item>
      ))}
    </Gallery>
  ),
} satisfies Story

export const EmptyMasterId = {
  play: async ({ canvasElement }) => {
    expect(canvasElement.querySelector('.ship-avatar-container')).toBeNull()
    expect(canvasElement.querySelector('img')).toBeNull()
  },
  render: () => <Avatar mstId={0} />,
} satisfies Story
