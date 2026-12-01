import type { Meta, StoryObj } from '@storybook/react-vite'

import React from 'react'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import { styled } from 'styled-components'
import i18next from 'views/env-parts/i18next'

import { createPresetPortState } from '../../../../.storybook/fixtures/presets'
import { openGlobalSearch } from './event'
import { GlobalSearch } from './index'

// The backdrop is absolutely positioned inside the poi-app area, so the story
// has to supply that area rather than let it escape the preview frame.
const Frame = styled.div`
  height: 560px;
  overflow: hidden;
  position: relative;
  width: 760px;
`

const openSearch = async (canvasElement: HTMLElement): Promise<HTMLInputElement> => {
  openGlobalSearch('ship')
  await waitFor(() =>
    expect(canvasElement.querySelector('.global-search-backdrop')).toBeInstanceOf(HTMLElement),
  )
  const input = canvasElement.querySelector('.global-search-backdrop input')
  expect(input).toBeInstanceOf(HTMLInputElement)
  if (!(input instanceof HTMLInputElement)) throw new Error('global search input not rendered')
  return input
}

const searchInputPlaceholder = () => i18next.t('main:Search by name or romaji')

const meta = {
  parameters: {
    layout: 'centered',
    portState: createPresetPortState(),
  },
  title: 'Chrome/GlobalSearch',
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

export const ShipsAndEquipment = {
  parameters: {
    a11y: {
      // The production panel has icon-only controls: clear search, close, and
      // the per-ship "search equipment" button, each named only by a Tooltip
      // (axe button-name). Legacy markup, left as-is.
      test: 'todo',
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await openSearch(canvasElement)

    const input = canvas.getByPlaceholderText(searchInputPlaceholder())
    await userEvent.type(input, '大和')
    expect(await canvas.findByText('大和改二')).toBeVisible()
    expect(canvas.getByText(i18next.t('main:{{count}} shown', { count: 1 }))).toBeVisible()

    // Switching roster clears the previous query and searches equipment.
    await userEvent.click(canvas.getByRole('radio', { name: i18next.t('main:Equip') }))
    await waitFor(() => {
      const nextInput = canvas.getByPlaceholderText(searchInputPlaceholder())
      expect(nextInput).toBeInstanceOf(HTMLInputElement)
      if (nextInput instanceof HTMLInputElement) expect(nextInput.value).toBe('')
    })

    const equipInput = canvas.getByPlaceholderText(searchInputPlaceholder())
    await userEvent.type(equipInput, '村田')
    expect(
      await canvas.findByText('天山一二型(村田隊)', { exact: false }),
    ).toBeVisible()
    expect(canvas.getByText(i18next.t('main:{{count}} shown', { count: 1 }))).toBeVisible()
    // The owned bomber is mounted on 赤城改二; the row says so instead of
    // claiming it is in stock.
    expect(canvas.getByText('赤城改二')).toBeVisible()
    expect(canvas.queryByText(i18next.t('main:In stock'))).toBeNull()

    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(canvasElement.querySelector('.global-search-backdrop')).toBeNull())
  },
  render: () => (
    <Frame>
      <GlobalSearch />
    </Frame>
  ),
} satisfies Story

export const ScopedEquipmentSearch = {
  parameters: {
    a11y: {
      // Same production icon-only controls as ShipsAndEquipment.
      test: 'todo',
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await openSearch(canvasElement)

    await userEvent.type(canvas.getByPlaceholderText(searchInputPlaceholder()), '大和')
    const resultName = await canvas.findByText('大和改二')
    const tile = resultName.parentElement
    const resultRow = tile?.parentElement
    expect(resultRow).toBeInstanceOf(HTMLElement)
    if (!(resultRow instanceof HTMLElement)) return

    const searchEquips = resultRow.querySelector('button')
    expect(searchEquips).toBeInstanceOf(HTMLElement)
    if (!(searchEquips instanceof HTMLElement)) return
    await userEvent.click(searchEquips)

    await waitFor(() => {
      expect(
        canvas.getByText(i18next.t('main:Equippable by {{name}}', { name: '大和改二' })),
      ).toBeVisible()
    })
    expect(
      canvas.getByRole('radio', { name: i18next.t('main:Any slot') }).getAttribute('aria-checked'),
    ).toBe('true')
    // Yamato Kai Ni has five normal slots and no reinforcement expansion.
    expect(canvas.getByRole('radio', { name: '5' })).toBeInstanceOf(HTMLElement)
    expect(canvas.queryByRole('radio', { name: i18next.t('main:Ex') })).toBeNull()
  },
  render: () => (
    <Frame>
      <GlobalSearch />
    </Frame>
  ),
} satisfies Story

export const NoMatches = {
  parameters: {
    a11y: {
      // Same production icon-only controls as ShipsAndEquipment.
      test: 'todo',
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await openSearch(canvasElement)

    await userEvent.type(canvas.getByPlaceholderText(searchInputPlaceholder()), 'zzzz')
    expect(await canvas.findByText(i18next.t('main:No matching entry'))).toBeVisible()
    expect(canvas.getByText(i18next.t('main:{{count}} shown', { count: 0 }))).toBeVisible()
  },
  render: () => (
    <Frame>
      <GlobalSearch />
    </Frame>
  ),
} satisfies Story
