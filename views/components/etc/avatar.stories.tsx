import type { Meta, StoryObj } from '@storybook/react-vite'

import React from 'react'
import { expect, waitFor } from 'storybook/test'
import { styled } from 'styled-components'
import { getShipAvatarBGByRarity, equipRankBackgrounds } from 'views/utils/game-utils'

import { createMockShip } from '../../../.storybook/fixtures/builders'
import { MOCK_EQUIP_IDS, MOCK_SHIP_IDS } from '../../../.storybook/fixtures/master-data'
import { createPresetPortState } from '../../../.storybook/fixtures/presets'
import { Avatar } from './avatar'

// The shared roster has a few real rarity tiers, but the gradient ramp covers
// every rank from common blue through the holo rainbow. These extra master-data
// ships fill the gaps so the gallery can compare all eight tiers side by side.
const RARITY_SHIP_IDS = [901, 902, 903, 904, 905, 906, 907, 908] as const
const FOREIGN_SHIP_ID = 999

const rarityShips = Object.fromEntries(
  RARITY_SHIP_IDS.map((id, index) => [
    id,
    createMockShip({
      api_backs: index + 1,
      api_ctype: 1,
      api_id: id,
      api_name: ['睦月', '如月', '弥生', '卯月', '皐月', '吹雪', '秋月', '大和'][index],
      api_stype: 2,
      api_yomi: `rarity-${index + 1}`,
    }),
  ]),
)

const foreignShip = createMockShip({
  api_backs: 8,
  api_ctype: 71,
  api_id: FOREIGN_SHIP_ID,
  api_name: 'Gangut',
  api_stype: 8,
  api_yomi: 'гангут',
})

const rarityPortState = createPresetPortState({
  const: {
    $ships: {
      ...rarityShips,
      [FOREIGN_SHIP_ID]: foreignShip,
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
  caption: string
  mstId: number
}

const RARITY_SAMPLES: ShipSample[] = RARITY_SHIP_IDS.map((mstId, index) => ({
  caption: `Rank ${index + 1}`,
  mstId,
}))

const EQUIP_SAMPLES: { caption: string; mstId: number; rank: number }[] = [
  { caption: 'Equipment rank 1', mstId: MOCK_EQUIP_IDS.fighter, rank: 1 },
  { caption: 'Equipment rank 3', mstId: MOCK_EQUIP_IDS.radar, rank: 3 },
  { caption: 'Equipment rank 5', mstId: MOCK_EQUIP_IDS.haMountAafd, rank: 5 },
]

const getAvatar = (canvasElement: HTMLElement, mstId: number): HTMLElement => {
  const avatar = canvasElement.querySelector(`[data-master-id="${mstId}"]`)
  expect(avatar).toBeInstanceOf(HTMLElement)
  if (!(avatar instanceof HTMLElement)) throw new Error(`avatar ${mstId} not rendered`)
  return avatar
}

const expectImageLoaded = async (image: HTMLImageElement) => {
  expect(image.src.startsWith('file:')).toBe(false)
  await waitFor(() => {
    expect(image.complete).toBe(true)
    expect(image.naturalWidth).toBeGreaterThan(0)
  })
}

// Compare a component background with the production gradient in the same
// browser, so the assertion does not depend on CSS serialisation details.
const resolveBackground = (background: string): string => {
  const probe = document.createElement('div')
  probe.style.background = background
  document.body.appendChild(probe)
  const resolved = getComputedStyle(probe).backgroundImage
  probe.remove()
  return resolved
}

const getBackground = (avatar: HTMLElement, selector: string): HTMLElement => {
  const background = avatar.querySelector(selector)
  expect(background).toBeInstanceOf(HTMLElement)
  if (!(background instanceof HTMLElement)) throw new Error(`${selector} not rendered`)
  return background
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

export const ShipCommonToHolo = {
  parameters: {
    a11y: {
      // Production Avatar renders the portrait as a decorative <img> without
      // alt text (axe image-alt). Tracked in poi#2753.
      test: 'todo',
    },
  },
  play: async ({ canvasElement }) => {
    const backgrounds = new Set<string>()

    for (const [index, { mstId }] of RARITY_SAMPLES.entries()) {
      const avatar = getAvatar(canvasElement, mstId)
      const image = avatar.querySelector('img.ship-avatar')
      const background = getBackground(avatar, '.ship-avatar-bg')

      expect(image).toBeInstanceOf(HTMLImageElement)
      if (!(image instanceof HTMLImageElement)) continue
      await expectImageLoaded(image)

      // Every rank paints its own gradient, and the common / holo split uses
      // the same class boundary as the production styling.
      expect(getComputedStyle(background).backgroundImage).toBe(
        resolveBackground(getShipAvatarBGByRarity(index + 1)),
      )
      backgrounds.add(getComputedStyle(background).backgroundImage)
      expect(
        background.classList.contains(index + 1 < 6 ? 'ship-avatar-bg-nr' : 'ship-avatar-bg-sr'),
      ).toBe(true)
    }

    expect(backgrounds.size).toBe(RARITY_SAMPLES.length)
  },
  render: () => (
    <Gallery>
      {RARITY_SAMPLES.map(({ caption, mstId }) => (
        <Item key={mstId}>
          <Avatar height={96} mstId={mstId} />
          <Caption>{caption}</Caption>
        </Item>
      ))}
    </Gallery>
  ),
} satisfies Story

export const ForeignShipRarity = {
  parameters: {
    a11y: {
      // Same production image-alt issue as ShipCommonToHolo (poi#2753).
      test: 'todo',
    },
  },
  play: async ({ canvasElement }) => {
    const domestic = getAvatar(canvasElement, MOCK_SHIP_IDS.yamatoKaiNi)
    const foreign = getAvatar(canvasElement, FOREIGN_SHIP_ID)

    const domesticImage = domestic.querySelector('img.ship-avatar')
    const foreignImage = foreign.querySelector('img.ship-avatar')
    expect(domesticImage).toBeInstanceOf(HTMLImageElement)
    expect(foreignImage).toBeInstanceOf(HTMLImageElement)
    if (
      !(domesticImage instanceof HTMLImageElement) ||
      !(foreignImage instanceof HTMLImageElement)
    ) {
      return
    }
    await expectImageLoaded(domesticImage)
    await expectImageLoaded(foreignImage)

    const domesticBackground = getComputedStyle(
      getBackground(domestic, '.ship-avatar-bg'),
    ).backgroundImage
    const foreignBackground = getComputedStyle(
      getBackground(foreign, '.ship-avatar-bg'),
    ).backgroundImage

    // Foreign rank-8 ships swap the sakura petals for the star motif; the
    // production helper is the source of truth for both gradients.
    expect(domesticBackground).toBe(resolveBackground(getShipAvatarBGByRarity(8, false)))
    expect(foreignBackground).toBe(resolveBackground(getShipAvatarBGByRarity(8, true)))
    expect(foreignBackground).not.toBe(domesticBackground)
  },
  render: () => (
    <Gallery>
      <Item>
        <Avatar height={96} mstId={MOCK_SHIP_IDS.yamatoKaiNi} />
        <Caption>Domestic rank 8 (sakura)</Caption>
      </Item>
      <Item>
        <Avatar height={96} mstId={FOREIGN_SHIP_ID} />
        <Caption>Foreign rank 8 (stars)</Caption>
      </Item>
    </Gallery>
  ),
} satisfies Story

export const DamagedState = {
  parameters: {
    a11y: {
      // Same production image-alt issue as ShipCommonToHolo (poi#2753).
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
    await expectImageLoaded(healthyImage)
    await expectImageLoaded(damagedImage)
    expect(getBackground(damaged, '.ship-avatar-bg')).toBeInstanceOf(HTMLElement)

    // The full-art mode keeps its wider, unfixed-width frame.
    const fullArt = canvasElement.querySelectorAll<HTMLElement>(
      `[data-master-id="${MOCK_SHIP_IDS.yamatoKaiNi}"]`,
    )[2]
    expect(fullArt).toBeInstanceOf(HTMLElement)
    if (!(fullArt instanceof HTMLElement)) return
    expect(fullArt.style.width).toBe('164px')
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

export const EquipAvatar = {
  parameters: {
    a11y: {
      // Same production image-alt issue as ShipCommonToHolo (poi#2753).
      test: 'todo',
    },
  },
  play: async ({ canvasElement }) => {
    const images = canvasElement.querySelectorAll('img.equip-avatar')
    const backgrounds = canvasElement.querySelectorAll('.equip-avatar-bg')
    expect(images).toHaveLength(EQUIP_SAMPLES.length)
    expect(backgrounds).toHaveLength(EQUIP_SAMPLES.length)
    expect(canvasElement.querySelector('.ship-avatar')).toBeNull()

    for (const [index, image] of Array.from(images).entries()) {
      expect(image).toBeInstanceOf(HTMLImageElement)
      if (!(image instanceof HTMLImageElement)) continue
      await expectImageLoaded(image)

      const background = backgrounds[index]
      expect(background).toBeInstanceOf(HTMLElement)
      if (!(background instanceof HTMLElement)) continue
      expect(getComputedStyle(background).backgroundImage).toBe(
        resolveBackground(equipRankBackgrounds[EQUIP_SAMPLES[index].rank]),
      )
    }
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

export const EmptyMstId = {
  play: async ({ canvasElement }) => {
    // The production component short-circuits to an empty <div> for mstId 0,
    // so no avatar container, image, or invalid image request is produced.
    expect(canvasElement.querySelector('.ship-avatar-container')).toBeNull()
    expect(canvasElement.querySelector('[data-master-id]')).toBeNull()
    expect(canvasElement.querySelector('img')).toBeNull()
  },
  render: () => <Avatar mstId={0} />,
} satisfies Story
