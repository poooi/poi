import type { Meta, StoryObj } from '@storybook/react-vite'

import React from 'react'
import { expect, userEvent, waitFor } from 'storybook/test'
import { styled } from 'styled-components'
import i18next from 'views/env-parts/i18next'
import { ShipLabelStatus } from 'views/utils/game-utils'

import { createPresetPortState } from '../../../.storybook/fixtures/presets'
import { eventShipTag, getEventShipTagDescription } from '../../../.storybook/fixtures/ship-tags'
import { StatusLabel } from './statuslabel'

type TextMatch = string | RegExp

const Frame = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
`

const shipTagState = createPresetPortState({
  fcd: {
    shiptag: eventShipTag,
  },
})

const meta = {
  component: StatusLabel,
  parameters: {
    layout: 'centered',
    portState: createPresetPortState(),
  },
  title: 'Ship/StatusLabel',
} satisfies Meta<typeof StatusLabel>

export default meta

type Story = StoryObj<typeof meta>

const getTag = (canvasElement: HTMLElement): HTMLElement => {
  const tag = canvasElement.querySelector('.bp6-tag')
  expect(tag).toBeInstanceOf(HTMLElement)
  if (!(tag instanceof HTMLElement)) throw new Error('status tag was not rendered')
  return tag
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

export const Retreated = {
  play: async ({ canvasElement }) => {
    const tag = getTag(canvasElement)
    expect(tag.classList.contains('bp6-intent-warning')).toBe(true)
    expect(tag.querySelector('[data-icon="reply"]')).toBeInstanceOf(Element)
    await hoverTooltip(tag, i18next.t('main:Retreated'))

    // `[]` is the production "no labels" branch and renders nothing at all.
    const emptyProbe = canvasElement.querySelector('[data-testid="empty-status-label"]')
    expect(emptyProbe).toBeInstanceOf(HTMLElement)
    expect(emptyProbe?.childElementCount).toBe(0)
    expect(canvasElement.querySelectorAll('.bp6-tag')).toHaveLength(1)
  },
  render: () => (
    <Frame>
      <StatusLabel label={[{ status: ShipLabelStatus.Retreated }]} />
      <div data-testid="empty-status-label">
        <StatusLabel label={[]} />
      </div>
    </Frame>
  ),
} satisfies Story

export const Repairing = {
  play: async ({ canvasElement }) => {
    const tag = getTag(canvasElement)
    expect(tag.querySelector('[data-icon="wrench"]')).toBeInstanceOf(Element)
    await hoverTooltip(tag, i18next.t('main:Repairing'))
  },
  render: () => <StatusLabel label={[{ status: ShipLabelStatus.Repairing }]} />,
} satisfies Story

export const ResupplyNeeded = {
  play: async ({ canvasElement }) => {
    const tag = getTag(canvasElement)
    expect(tag.classList.contains('bp6-intent-warning')).toBe(true)
    expect(tag.querySelector('[data-icon="database"]')).toBeInstanceOf(Element)
    await hoverTooltip(tag, i18next.t('main:Resupply Needed'))
  },
  render: () => <StatusLabel label={[{ status: ShipLabelStatus.ResupplyNeeded }]} />,
} satisfies Story

export const ShipTagColored = {
  parameters: {
    portState: shipTagState,
  },
  play: async ({ canvasElement }) => {
    const tag = getTag(canvasElement)
    expect(tag.querySelector('[data-icon="tag"]')).toBeInstanceOf(Element)
    expect(getComputedStyle(tag).color).toBe('rgb(18, 52, 86)')
    await hoverTooltip(tag, getEventShipTagDescription())
  },
  render: () => <StatusLabel label={[{ sallyArea: 1, status: ShipLabelStatus.ShipTag }]} />,
} satisfies Story

export const MultipleCombined = {
  parameters: {
    portState: shipTagState,
  },
  play: async ({ canvasElement }) => {
    const tag = getTag(canvasElement)
    expect(tag.classList.contains('bp6-intent-warning')).toBe(true)
    const tooltip = await hoverTooltip(tag, i18next.t('main:Retreated'))
    expect(tooltip.textContent).toContain(i18next.t('main:Repairing'))
    expect(tooltip.textContent).toContain(i18next.t('main:Resupply Needed'))
    expect(tooltip.textContent).toContain(getEventShipTagDescription())
  },
  render: () => (
    <StatusLabel
      label={[
        { status: ShipLabelStatus.Retreated },
        { status: ShipLabelStatus.Repairing },
        { status: ShipLabelStatus.ResupplyNeeded },
        { sallyArea: 1, status: ShipLabelStatus.ShipTag },
      ]}
    />
  ),
} satisfies Story
