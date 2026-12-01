import type { Meta, StoryObj } from '@storybook/react-vite'

import React from 'react'
import { expect, within } from 'storybook/test'
import { styled } from 'styled-components'
import i18next from 'views/env-parts/i18next'

import { createMockQuest } from '../../../../.storybook/fixtures/builders'
import { createPresetPortState } from '../../../../.storybook/fixtures/presets'
import { TaskPanel } from './task-panel'

const NOW = Date.now()

const Frame = styled.div`
  height: 340px;
  width: 760px;
`

const mixedQuests = [
  createMockQuest({
    api_category: 1,
    api_detail: '編成任務の説明',
    api_no: 101,
    api_progress_flag: 1,
    api_state: 2,
    api_title: '「第一艦隊」を編成せよ！',
  }),
  createMockQuest({
    api_category: 2,
    api_detail: '遠征任務の説明',
    api_no: 102,
    api_progress_flag: 2,
    api_state: 2,
    api_title: '「遠征」を3回成功させよう！',
  }),
  createMockQuest({
    api_category: 3,
    api_detail: '演習任務の説明',
    api_no: 103,
    api_progress_flag: 0,
    api_state: 3,
    api_title: '「演習」で練度向上！',
  }),
  createMockQuest({
    api_category: 4,
    api_detail: '季常任務の説明',
    api_no: 104,
    api_progress_flag: 0,
    api_state: 2,
    api_title: '戦果拡張任務！「Z作戦」前段',
  }),
  createMockQuest({
    api_category: 1,
    api_detail: '資源輸送任務の説明',
    api_no: 105,
    api_progress_flag: 0,
    api_state: 2,
    api_title: '製油所地帯沿岸の安全確保',
  }),
]

const mixedActiveQuests = Object.fromEntries(
  mixedQuests.map((quest) => [quest.api_no, { detail: quest, time: NOW }]),
)

const mixedPortState = createPresetPortState({
  info: {
    quests: {
      activeCapacity: 8,
      activeNum: mixedQuests.length,
      activeQuests: mixedActiveQuests,
      records: {
        105: {
          battle_win: { count: 6, description: '撃破数', required: 12 },
          id: 105,
        },
      },
    },
  },
})

const meta = {
  args: {
    editable: false,
  },
  component: TaskPanel,
  parameters: {
    layout: 'centered',
  },
  title: 'Main/TaskPanel',
} satisfies Meta<typeof TaskPanel>

export default meta

type Story = StoryObj<typeof meta>

export const MixedProgress = {
  parameters: {
    portState: mixedPortState,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    const getQuestRow = async (title: string): Promise<HTMLElement> => {
      const label = await canvas.findByText(title)
      const row = label.closest('.task-item')
      expect(row).toBeInstanceOf(HTMLElement)
      if (!(row instanceof HTMLElement)) throw new Error(`quest row for ${title} not rendered`)
      return row
    }

    const getProgressTag = (row: HTMLElement): HTMLElement => {
      const tag = row.querySelector('.quest-progress')
      expect(tag).toBeInstanceOf(HTMLElement)
      if (!(tag instanceof HTMLElement)) throw new Error('quest progress tag not rendered')
      return tag
    }

    const getCategoryColor = (row: HTMLElement): string => {
      const bullet = row.querySelector('.cat-indicator')
      expect(bullet).toBeInstanceOf(HTMLElement)
      if (!(bullet instanceof HTMLElement)) throw new Error('quest category bullet not rendered')
      return getComputedStyle(bullet).backgroundColor
    }

    const halfRow = await getQuestRow('「第一艦隊」を編成せよ！')
    const halfTag = getProgressTag(halfRow)
    expect(halfTag).toHaveTextContent('50%')
    expect(halfTag).toHaveClass('bp6-intent-warning')
    expect(getCategoryColor(halfRow)).toBe('rgb(25, 187, 46)')

    const mostRow = await getQuestRow('「遠征」を3回成功させよう！')
    const mostTag = getProgressTag(mostRow)
    expect(mostTag).toHaveTextContent('80%')
    expect(mostTag).toHaveClass('bp6-intent-primary')
    expect(getCategoryColor(mostRow)).toBe('rgb(231, 57, 57)')

    const completedRow = await getQuestRow('「演習」で練度向上！')
    const completedTag = getProgressTag(completedRow)
    expect(completedTag).toHaveTextContent(i18next.t('main:Completed'))
    expect(completedTag).toHaveClass('bp6-intent-success')
    expect(getCategoryColor(completedRow)).toBe('rgb(135, 218, 97)')

    const inProgressRow = await getQuestRow('戦果拡張任務！「Z作戦」前段')
    const inProgressTag = getProgressTag(inProgressRow)
    expect(inProgressTag).toHaveTextContent(i18next.t('main:In progress'))
    expect(inProgressTag.className).not.toMatch(/bp6-intent-/)
    expect(getCategoryColor(inProgressRow)).toBe('rgb(22, 194, 163)')

    const numericRow = await getQuestRow('製油所地帯沿岸の安全確保')
    const numericTag = getProgressTag(numericRow)
    expect(numericTag).toHaveTextContent('6 / 12')
    expect(numericTag).toHaveClass('bp6-intent-warning')
    expect(getCategoryColor(numericRow)).toBe('rgb(25, 187, 46)')

    expect(await canvas.findAllByText(i18next.t('main:Empty quest'))).toHaveLength(3)
  },
  render: (args) => (
    <Frame>
      <TaskPanel {...args} />
    </Frame>
  ),
} satisfies Story

export const EmptyQuestList = {
  parameters: {
    portState: createPresetPortState({
      info: {
        quests: {
          activeCapacity: 5,
          activeNum: 0,
          activeQuests: {},
        },
      },
    }),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    expect(await canvas.findAllByText(i18next.t('main:Empty quest'))).toHaveLength(5)
    expect(await canvas.findAllByText(i18next.t('main:Locked'))).toHaveLength(2)
    expect(canvasElement.querySelectorAll('.quest-progress')).toHaveLength(0)
  },
  render: (args) => (
    <Frame>
      <TaskPanel {...args} />
    </Frame>
  ),
} satisfies Story

export const RefreshPending = {
  parameters: {
    portState: createPresetPortState({
      info: {
        quests: {
          activeCapacity: 6,
          activeNum: 4,
          activeQuests: {},
        },
      },
    }),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    expect(await canvas.findAllByText(i18next.t('main:To be refreshed'))).toHaveLength(4)
    expect(await canvas.findAllByText(i18next.t('main:Empty quest'))).toHaveLength(2)
    expect(await canvas.findAllByText(i18next.t('main:Locked'))).toHaveLength(1)
  },
  render: (args) => (
    <Frame>
      <TaskPanel {...args} />
    </Frame>
  ),
} satisfies Story
