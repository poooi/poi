import type { Meta, StoryObj } from '@storybook/react-vite'

import React from 'react'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import { styled } from 'styled-components'
import i18next from 'views/env-parts/i18next'

import { createPresetPortState } from '../../../.storybook/fixtures/presets'
import { Slotitems } from './slotitems'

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

const expectIconsLoaded = async (canvasElement: HTMLElement) => {
  const images = Array.from(canvasElement.querySelectorAll('img'))
  expect(images.length).toBeGreaterThan(0)
  for (const image of images) {
    expect(image.src.startsWith('file:')).toBe(false)
    await waitFor(() => expect(image.naturalWidth).toBeGreaterThan(0))
  }
}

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

export const AntiAirLoadout = {
  parameters: {
    a11y: {
      // Production slot icons are labels-less <img> elements inside a tooltip
      // trigger, so the images have no alt text (image-alt). The slot container
      // itself is not focusable either. Tracked in poi#2756.
      test: 'todo',
    },
  },
  play: async ({ canvasElement }) => {
    await expectIconsLoaded(canvasElement)

    const containers = canvasElement.querySelectorAll('.slotitem-container')
    expect(containers).toHaveLength(4)
    // Four visible slots: two high-angle mounts, a radar, and the ex-slot sonar.
    expect(containers[3]?.getAttribute('data-onslot')).toBe('+')

    await userEvent.hover(containers[0])
    await waitFor(() => {
      expect(within(document.body).getByText(/10cm連装高角砲\+高射装置/)).toBeVisible()
    })
  },
  render: (args) => (
    <Frame>
      <Section>
        <Caption>{i18next.t('resources:秋月改')}</Caption>
        <Slotitems {...args} />
      </Section>
    </Frame>
  ),
} satisfies Story

export const CarrierAircraft = {
  parameters: {
    a11y: {
      // Same production slot icon / tooltip issue as AntiAirLoadout (image-alt),
      // tracked in poi#2756.
      test: 'todo',
    },
    portState: createPresetPortState({}),
  },
  play: async ({ canvasElement }) => {
    await expectIconsLoaded(canvasElement)

    const containers = canvasElement.querySelectorAll('.slotitem-container')
    expect(containers).toHaveLength(5)
    expect(Array.from(containers, (slot) => slot.getAttribute('data-onslot'))).toEqual([
      '13',
      '13',
      '20',
      '7',
      '4',
    ])
    // The third slot lost aircraft (20 of 32), so its onslot badge keeps the
    // warning colour while the first two full squadrons stay normal.
    expect(containers[2]?.getAttribute('data-onslot')).toBe('20')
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

export const MainGunAndEmptySlots = {
  parameters: {
    a11y: {
      // Same production slot icon / tooltip issue as AntiAirLoadout (image-alt),
      // tracked in poi#2756.
      test: 'todo',
    },
  },
  play: async ({ canvasElement }) => {
    await expectIconsLoaded(canvasElement)

    const containers = canvasElement.querySelectorAll('.slotitem-container')
    expect(containers).toHaveLength(3)
    expect(containers[1]?.getAttribute('data-onslot')).toBe('0')
    // The third slot is empty, while the ex-slot stays hidden because it is locked.
    expect(containers[2]?.querySelector('img')).toBeInstanceOf(HTMLImageElement)
    expect(canvasElement.querySelectorAll('.slotitem-container')).toHaveLength(3)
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
