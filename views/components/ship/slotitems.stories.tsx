import type { Meta, StoryObj } from '@storybook/react-vite'

import React from 'react'
import { expect, userEvent, waitFor } from 'storybook/test'
import { styled } from 'styled-components'
import i18next from 'views/env-parts/i18next'

import { createMockOwnedEquip } from '../../../.storybook/fixtures/builders'
import { createPresetPortState } from '../../../.storybook/fixtures/presets'
import { LandbaseSlotitems, Slotitems } from './slotitems'

type TextMatch = string | RegExp

const EX_TURBINE_OWNED_ID = 123

const Frame = styled.div`
  display: flex;
  flex-direction: column;
  gap: 18px;
  width: 360px;
`

const Section = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
`

const Caption = styled.span`
  font-size: 80%;
  opacity: 0.8;
`

const gunsAndRadarsState = createPresetPortState({
  info: {
    equips: {
      103: { api_level: 3 },
      105: { api_level: 10 },
      107: { api_level: 10 },
      116: { api_level: 10 },
    },
    ships: {
      2: {
        api_slot: [105, 116, 107, 103, 106],
        api_slot_ex: 0,
      },
    },
  },
})

const carrierPlanesState = createPresetPortState({
  info: {
    ships: {
      3: {
        api_onslot: [21, 21, 20, 12, 4],
      },
    },
  },
})

const withExSlotState = createPresetPortState({
  info: {
    equips: {
      [EX_TURBINE_OWNED_ID]: createMockOwnedEquip({
        api_id: EX_TURBINE_OWNED_ID,
        api_slotitem_id: 87,
      }),
    },
    ships: {
      4: {
        api_slot_ex: EX_TURBINE_OWNED_ID,
      },
    },
  },
})

const meta = {
  args: {
    shipId: 1,
  },
  component: Slotitems,
  parameters: {
    layout: 'centered',
    portState: createPresetPortState(),
  },
  title: 'Ship/Slotitems',
} satisfies Meta<typeof Slotitems>

export default meta

type Story = StoryObj<typeof meta>

const expectIconsLoaded = async (root: ParentNode, expectedCount: number) => {
  const images = Array.from(root.querySelectorAll<HTMLImageElement>('.slotitem-img'))
  expect(images).toHaveLength(expectedCount)
  for (const image of images) {
    expect(image.src.startsWith('file:')).toBe(false)
    await waitFor(() => {
      expect(image.complete).toBe(true)
      expect(image.naturalWidth).toBeGreaterThan(0)
    })
  }
}

const getTooltipContaining = async (matcher: TextMatch): Promise<HTMLElement> => {
  let tooltip: HTMLElement | undefined
  await waitFor(() => {
    tooltip = Array.from(document.body.querySelectorAll<HTMLElement>('.bp6-tooltip')).find(
      (element) => {
        const content = element.querySelector<HTMLElement>('.bp6-popover-content')
        if (!content || content.getClientRects().length === 0) return false
        const text = content.textContent ?? ''
        return typeof matcher === 'string' ? text.includes(matcher) : matcher.test(text)
      },
    )
    expect(tooltip).toBeInstanceOf(HTMLElement)
  })
  if (!tooltip) throw new Error(`no open tooltip contained "${String(matcher)}"`)
  return tooltip
}

const hoverTooltip = async (target: Element | null, matcher: TextMatch): Promise<HTMLElement> => {
  expect(target).toBeInstanceOf(HTMLElement)
  if (!(target instanceof HTMLElement)) throw new Error('tooltip target was not rendered')
  await userEvent.hover(target)
  return getTooltipContaining(matcher)
}

const expectImprovement = (tooltip: HTMLElement, level: number) => {
  const improvement = tooltip.querySelector('strong')
  expect(improvement).toBeInstanceOf(HTMLElement)
  expect(improvement?.textContent?.trim()).toBe(String(level))
}

export const GunsAndRadars = {
  parameters: {
    a11y: {
      // Production slot icons are labels-less <img> elements inside a tooltip
      // trigger, so the images have no alt text (image-alt). The slot container
      // itself is not focusable either. Tracked in poi#2756.
      test: 'todo',
    },
    portState: gunsAndRadarsState,
  },
  play: async ({ canvasElement }) => {
    await expectIconsLoaded(canvasElement, 5)

    const containers = canvasElement.querySelectorAll<HTMLElement>('.slotitem-container')
    expect(containers).toHaveLength(5)
    // Gun and radar slots do not consume aircraft, so their onslot badge is hidden.
    expect(
      Array.from(containers).every((container) => container.classList.contains('without-onslot')),
    ).toBe(true)

    const gunTip = await hoverTooltip(containers[0], i18next.t('resources:12.7cm連装砲B型改二'))
    expectImprovement(gunTip, 10)

    const radarTip = await hoverTooltip(containers[2], i18next.t('resources:13号対空電探改'))
    expectImprovement(radarTip, 10)
  },
  render: () => (
    <Frame>
      <Section>
        <Caption>{i18next.t('resources:大和改二')}</Caption>
        <Slotitems shipId={2} />
      </Section>
    </Frame>
  ),
} satisfies Story

export const CarrierPlanes = {
  parameters: {
    a11y: {
      // Same production slot icon / tooltip issue as GunsAndRadars (image-alt),
      // tracked in poi#2756.
      test: 'todo',
    },
    portState: carrierPlanesState,
  },
  play: async ({ canvasElement }) => {
    await expectIconsLoaded(canvasElement, 5)

    const containers = canvasElement.querySelectorAll<HTMLElement>('.slotitem-container')
    expect(containers).toHaveLength(5)
    expect(Array.from(containers, (slot) => slot.getAttribute('data-onslot'))).toEqual([
      '21',
      '21',
      '20',
      '12',
      '4',
    ])
    // The third slot lost aircraft (20 of 32), so its onslot badge keeps the
    // warning colour while the first two full squadrons stay normal.
    expect(getComputedStyle(containers[2]).color).not.toBe(getComputedStyle(containers[0]).color)

    const fighterTip = await hoverTooltip(
      containers[0],
      i18next.t('resources:零式艦戦53型(岩本隊)'),
    )
    expectImprovement(fighterTip, 10)
    const proficiency = fighterTip.querySelector<HTMLImageElement>('.alv-img')
    expect(proficiency).toBeInstanceOf(HTMLImageElement)
    expect(proficiency?.src).toContain('alv7.svg')
    await waitFor(() => expect(proficiency?.naturalWidth).toBeGreaterThan(0))

    const bomberTip = await hoverTooltip(containers[2], i18next.t('resources:天山一二型(村田隊)'))
    expectImprovement(bomberTip, 7)
    expect(bomberTip.querySelector('.alv-img')?.getAttribute('src')).toContain('alv7.svg')
  },
  render: () => (
    <Frame>
      <Section>
        <Caption>{i18next.t('resources:赤城改二')}</Caption>
        <Slotitems shipId={3} />
      </Section>
    </Frame>
  ),
} satisfies Story

export const WithExSlot = {
  parameters: {
    a11y: {
      // Same production slot icon / tooltip issue as GunsAndRadars (image-alt),
      // tracked in poi#2756.
      test: 'todo',
    },
    portState: withExSlotState,
  },
  play: async ({ canvasElement }) => {
    await expectIconsLoaded(canvasElement, 6)

    const containers = canvasElement.querySelectorAll<HTMLElement>('.slotitem-container')
    expect(containers).toHaveLength(6)
    expect(containers[5].getAttribute('data-onslot')).toBe('+')
    expect(containers[5].classList.contains('with-onslot')).toBe(true)

    const exTip = await hoverTooltip(containers[5], i18next.t('resources:新型高温高圧缶'))
    expect(exTip.textContent).toContain(i18next.t('resources:新型高温高圧缶'))
  },
  render: () => (
    <Frame>
      <Section>
        <Caption>{i18next.t('resources:夕張改二特')}</Caption>
        <Slotitems shipId={4} />
      </Section>
    </Frame>
  ),
} satisfies Story

export const EmptySlots = {
  parameters: {
    a11y: {
      // Same production slot icon / tooltip issue as GunsAndRadars (image-alt),
      // tracked in poi#2756.
      test: 'todo',
    },
  },
  play: async ({ canvasElement }) => {
    await expectIconsLoaded(canvasElement, 3)

    const containers = canvasElement.querySelectorAll<HTMLElement>('.slotitem-container')
    expect(containers).toHaveLength(3)
    expect(Array.from(containers, (slot) => slot.getAttribute('data-onslot'))).toEqual([
      '0',
      '0',
      '0',
    ])
    // The third main slot is empty, and the fourth direct child is the locked
    // ex-slot placeholder (no icon, no tooltip).
    expect(canvasElement.querySelectorAll('.slotitems > .bp6-popover-target')).toHaveLength(3)
    expect(canvasElement.querySelectorAll('.slotitems > div')).toHaveLength(1)
    expect(containers[2].querySelector('img')).toBeInstanceOf(HTMLImageElement)
  },
  render: () => (
    <Frame>
      <Section>
        <Caption>{i18next.t('resources:吹雪改二')}</Caption>
        <Slotitems shipId={5} />
      </Section>
    </Frame>
  ),
} satisfies Story

export const LandbaseSquadronSlots = {
  parameters: {
    a11y: {
      // Same production slot icon / tooltip issue as GunsAndRadars (image-alt),
      // tracked in poi#2756.
      test: 'todo',
    },
  },
  play: async ({ canvasElement }) => {
    await expectIconsLoaded(canvasElement, 8)

    const slotitems = canvasElement.querySelectorAll('.slotitems')
    expect(slotitems).toHaveLength(2)
    const readyBase = slotitems[0]
    const fatiguedBase = slotitems[1]
    expect(readyBase).toBeInstanceOf(HTMLElement)
    expect(fatiguedBase).toBeInstanceOf(HTMLElement)
    if (!(readyBase instanceof HTMLElement) || !(fatiguedBase instanceof HTMLElement)) return

    const readyContainers = readyBase.querySelectorAll<HTMLElement>('.slotitem-container')
    expect(Array.from(readyContainers, (slot) => slot.getAttribute('data-onslot'))).toEqual([
      '21',
      '21',
      '20',
      '12',
    ])
    expect(getComputedStyle(readyContainers[2]).color).not.toBe(
      getComputedStyle(readyContainers[0]).color,
    )

    const planeTip = await hoverTooltip(
      readyContainers[0],
      i18next.t('resources:零式艦戦53型(岩本隊)'),
    )
    expectImprovement(planeTip, 10)
    expect(planeTip.querySelector('.alv-img')?.getAttribute('src')).toContain('alv7.svg')

    // The second squadron is tired / fatigued, and its third plane is relocating.
    const fatiguedContainers = fatiguedBase.querySelectorAll<HTMLElement>('.slotitem-container')
    expect(fatiguedContainers[0].style.filter).toContain('drop-shadow')
    expect(fatiguedContainers[1].style.filter).toContain('drop-shadow')
    expect(fatiguedContainers[2].style.opacity).toBe('0.5')
  },
  render: () => (
    <Frame>
      <Section>
        <Caption>LBAS 1</Caption>
        <LandbaseSlotitems landbaseId={0} />
      </Section>
      <Section>
        <Caption>LBAS 2</Caption>
        <LandbaseSlotitems landbaseId={1} />
      </Section>
    </Frame>
  ),
} satisfies Story
