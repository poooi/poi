import type { Meta, StoryObj } from '@storybook/react-vite'
import type { QuestGoalTable, QuestRecord } from 'views/redux/info/quests'

import React from 'react'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import { styled } from 'styled-components'
import { GlobalSearch } from 'views/components/etc/global-search'
import i18next from 'views/env-parts/i18next'

import { createMockQuest } from '../../../../.storybook/fixtures/builders'
import { createPresetPortState } from '../../../../.storybook/fixtures/presets'
import { TaskPanel } from './task-panel'

const NOW = Date.now()

const Frame = styled.div`
  height: 340px;
  width: 760px;
`

// stands in for poi-app's panel area, which the quest detail dialog covers
const AppArea = styled.div`
  height: 480px;
  position: relative;
  width: 760px;
`

const OverflowFrame = styled.div`
  height: 140px;
  width: 400px;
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
          battle_win: { count: 6, description: '作戰', required: 12 },
          id: 105,
        },
      },
    },
  },
})

const trackedQuests = [
  createMockQuest({
    api_category: 2,
    api_detail: '演習任務の説明',
    api_no: 301,
    api_progress_flag: 0,
    api_state: 2,
    api_title: '「演習」で練度向上！',
  }),
  createMockQuest({
    api_category: 2,
    api_detail: '遠征任務の説明',
    api_no: 302,
    api_progress_flag: 0,
    api_state: 2,
    api_title: '「遠征」を3回成功させよう！',
  }),
  createMockQuest({
    api_category: 4,
    api_detail: '季常任務の説明',
    api_no: 303,
    api_progress_flag: 0,
    api_state: 2,
    api_title: '戦果拡張任務！「Z作戦」前段',
  }),
]

const trackedRecord: Record<string, QuestRecord> = {
  301: {
    'practice_win@S': { count: 2, description: '演習勝利 S', required: 3 },
    id: 301,
  },
  302: {
    id: 302,
    sally: { count: 12, description: 'BOSS戰', required: 12 },
  },
  303: {
    id: 303,
    sally: { count: 1, description: '作戰', required: 4 },
  },
}

const trackedGoals: QuestGoalTable = {
  301: {
    'practice_win@S': { description: '演習勝利 S', required: 3 },
    type: 2,
  },
  // Fleet I's flagship is 秋月改 (330), so only fleet 1 meets the requirement.
  302: {
    sally: { description: 'BOSS戰', flagshipId: [330], required: 12 },
    type: 2,
  },
  // No preset fleet has this flagship, so no fleet qualifies.
  303: {
    sally: { description: '作戰', flagshipId: [999], required: 4 },
    type: 2,
  },
}

const trackedPortState = createPresetPortState({
  info: {
    quests: {
      activeCapacity: 5,
      activeNum: trackedQuests.length,
      activeQuests: Object.fromEntries(
        trackedQuests.map((quest) => [quest.api_no, { detail: quest, time: NOW }]),
      ),
      questGoals: trackedGoals,
      records: trackedRecord,
    },
  },
})

const overflowTitles = [
  '「第一艦隊」を編成せよ！',
  '「遠征」を3回成功させよう！',
  '「演習」で練度向上！',
  '戦果拡張任務！「Z作戦」前段',
  '製油所地帯沿岸の安全確保',
  '鎮守府正面海域の安全確保',
  '南西諸島沖の安全確保',
  '製油所地帯を防衛せよ！',
  '南西諸島防衛線を強化せよ！',
  '海上輸送路の安全確保',
  '「水上機母艦」を配備せよ！',
  '新型艦建造の準備をせよ！',
]

const overflowQuests = overflowTitles.map((title, index) =>
  createMockQuest({
    api_category: (index % 4) + 1,
    api_detail: `${title}の説明`,
    api_no: 200 + index,
    api_progress_flag: index % 3,
    api_state: 2,
    api_title: title,
  }),
)

const overflowPortState = createPresetPortState({
  info: {
    quests: {
      activeCapacity: overflowQuests.length,
      activeNum: overflowQuests.length,
      activeQuests: Object.fromEntries(
        overflowQuests.map((quest) => [quest.api_no, { detail: quest, time: NOW }]),
      ),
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

const getQuestRow = async (canvas: ReturnType<typeof within>, title: string) => {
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

const hoverQuestName = async (canvas: ReturnType<typeof within>, title: string) => {
  const label = await canvas.findByText(title)
  await userEvent.hover(label)
}

const hoverProgress = async (tag: HTMLElement) => {
  await userEvent.hover(tag)
}

export const MixedQuests = {
  parameters: {
    portState: mixedPortState,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    const halfRow = await getQuestRow(canvas, '「第一艦隊」を編成せよ！')
    const halfTag = getProgressTag(halfRow)
    expect(halfTag).toHaveTextContent('50%')
    expect(halfTag).toHaveClass('bp6-intent-warning')
    expect(getCategoryColor(halfRow)).toBe('rgb(25, 187, 46)')

    const mostRow = await getQuestRow(canvas, '「遠征」を3回成功させよう！')
    const mostTag = getProgressTag(mostRow)
    expect(mostTag).toHaveTextContent('80%')
    expect(mostTag).toHaveClass('bp6-intent-primary')
    expect(getCategoryColor(mostRow)).toBe('rgb(231, 57, 57)')

    const completedRow = await getQuestRow(canvas, '「演習」で練度向上！')
    const completedTag = getProgressTag(completedRow)
    expect(completedTag).toHaveTextContent(i18next.t('main:Completed'))
    expect(completedTag).toHaveClass('bp6-intent-success')
    expect(getCategoryColor(completedRow)).toBe('rgb(135, 218, 97)')

    const inProgressRow = await getQuestRow(canvas, '戦果拡張任務！「Z作戦」前段')
    const inProgressTag = getProgressTag(inProgressRow)
    expect(inProgressTag).toHaveTextContent(i18next.t('main:In progress'))
    expect(inProgressTag.className).not.toMatch(/bp6-intent-/)
    expect(getCategoryColor(inProgressRow)).toBe('rgb(22, 194, 163)')

    const numericRow = await getQuestRow(canvas, '製油所地帯沿岸の安全確保')
    const numericTag = getProgressTag(numericRow)
    expect(numericTag).toHaveTextContent('6 / 12')
    expect(numericTag).toHaveClass('bp6-intent-warning')
    expect(getCategoryColor(numericRow)).toBe('rgb(25, 187, 46)')

    expect(await canvas.findAllByText(i18next.t('main:Empty quest'))).toHaveLength(3)

    // The quest title Tooltip carries the whole in-game detail text.
    await hoverQuestName(canvas, '「第一艦隊」を編成せよ！')
    await waitFor(() => {
      expect(within(document.body).getByText('編成任務の説明')).toBeVisible()
    })

    // The progress Tooltip breaks the tracked goal down into its subgoal.
    await hoverProgress(numericTag)
    await waitFor(() => {
      expect(within(document.body).getByText(`${i18next.t('data:作戰')} - 6 / 12`)).toBeVisible()
    })
  },
  render: (args) => (
    <Frame>
      <TaskPanel {...args} />
    </Frame>
  ),
} satisfies Story

export const EmptyQuests = {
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

export const WithTrackedGoals = {
  parameters: {
    portState: trackedPortState,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    const halfRow = await getQuestRow(canvas, '「演習」で練度向上！')
    const halfTag = getProgressTag(halfRow)
    expect(halfTag).toHaveTextContent('2 / 3')
    expect(halfTag).toHaveClass('bp6-intent-warning')
    await hoverProgress(halfTag)
    await waitFor(() => {
      expect(
        within(document.body).getByText(`${i18next.t('data:演習勝利 S')} - 2 / 3`),
      ).toBeVisible()
    })

    const completedRow = await getQuestRow(canvas, '「遠征」を3回成功させよう！')
    const completedTag = getProgressTag(completedRow)
    expect(completedTag).toHaveTextContent('12 / 12')
    expect(completedTag).toHaveClass('bp6-intent-success')
    await hoverProgress(completedTag)
    await waitFor(() => {
      const tooltip = within(document.body)
      expect(tooltip.getByText(`${i18next.t('data:BOSS戰')} - 12 / 12`)).toBeVisible()
      expect(
        tooltip.getByText(i18next.t('main:Fleets meeting composition requirements'), {
          exact: false,
        }),
      ).toBeVisible()
      expect(tooltip.getByRole('img', { name: '1' })).toBeVisible()
    })

    const noneRow = await getQuestRow(canvas, '戦果拡張任務！「Z作戦」前段')
    const noneTag = getProgressTag(noneRow)
    expect(noneTag).toHaveTextContent('1 / 4')
    expect(noneTag.className).not.toMatch(/bp6-intent-/)
    await hoverProgress(noneTag)
    await waitFor(() => {
      const tooltip = within(document.body)
      expect(tooltip.getByText(`${i18next.t('data:作戰')} - 1 / 4`)).toBeVisible()
      expect(
        tooltip.getByText(i18next.t('main:No fleet meets composition requirements')),
      ).toBeVisible()
    })
  },
  render: (args) => (
    <Frame>
      <TaskPanel {...args} />
    </Frame>
  ),
} satisfies Story

const detailQuest = createMockQuest({
  api_category: 2,
  api_detail: '5-1、5-4のボスにS勝利せよ。旗艦秋月改、随伴に吹雪改二または皐月改二2隻。',
  api_no: 401,
  api_progress_flag: 0,
  api_state: 2,
  api_title: '拡張「六水戦」、最前線へ',
})

// both subgoals share the flagship and the OR-ed escorts, so those are hoisted;
// only 5-4 also asks for two destroyers
const detailFleet = {
  flagshipId: [330],
  escortshipId: [
    [[426], 1],
    [[418], 2],
  ] satisfies Array<[number[], number]>,
}

const detailPortState = createPresetPortState({
  info: {
    quests: {
      activeCapacity: 5,
      activeNum: 1,
      activeQuests: { 401: { detail: detailQuest, time: NOW } },
      questGoals: {
        401: {
          type: 4,
          'battle_boss_win_rank_s@51': {
            ...detailFleet,
            description: '5-1 S',
            maparea: [51],
            required: 1,
          },
          'battle_boss_win_rank_s@54': {
            ...detailFleet,
            description: '5-4 S',
            escortshiptype: [[[2], 2]],
            maparea: [54],
            required: 1,
          },
        },
      },
      records: {
        401: {
          'battle_boss_win_rank_s@51': { count: 1, description: '5-1 S', required: 1 },
          'battle_boss_win_rank_s@54': { count: 0, description: '5-4 S', required: 1 },
          id: 401,
        },
      },
    },
  },
})

export const OpenQuestDetail = {
  parameters: {
    portState: detailPortState,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const name = (raw: string) => i18next.t(`resources:${raw}`, { keySeparator: 'chiba' })

    const row = await getQuestRow(canvas, '拡張「六水戦」、最前線へ')
    const tag = getProgressTag(row)
    expect(tag).toHaveClass('bp6-interactive')
    await userEvent.click(tag)

    const dialog = await within(document.body).findByRole('dialog')
    // rendered into the panel area rather than over the whole window
    expect(canvasElement.querySelector('#poi-app-area')?.contains(dialog)).toBe(true)
    const body = within(dialog)
    // the panel fades in
    await waitFor(() =>
      expect(body.getByText(i18next.t('main:QuestReq_requirements'))).toBeVisible(),
    )
    expect(body.getByText(i18next.t('main:QuestPeriod_quarterly'))).toBeVisible()
    expect(body.getByText(i18next.t('main:QuestReq_requirements'))).toBeVisible()
    expect(body.getByText(name('秋月改'))).toBeVisible()
    // escortshipId entries are OR-ed onto one line
    expect(dialog).toHaveTextContent(
      `${name('吹雪改二')} ×1${i18next.t('main:QuestReq_or')}${name('皐月改二')} ×2`,
    )
    expect(body.getByText(`${i18next.t('main:QuestReq_progress')} 1 / 2`)).toBeVisible()

    const subgoals = dialog.querySelectorAll('.quest-subgoal')
    expect(subgoals).toHaveLength(2)
    // the condition only 5-4 has stays on its row
    expect(subgoals[0]).not.toHaveTextContent(name('駆逐艦'))
    expect(subgoals[1]).toHaveTextContent(`${name('駆逐艦')} ×2`)

    // a ship name looks the ship up, on top of the dialog
    const getSearch = () => canvasElement.querySelector<HTMLElement>('.global-search-backdrop')
    await userEvent.click(body.getByRole('button', { name: name('秋月改') }))
    await waitFor(() => expect(getSearch()?.querySelector('input')).toHaveValue(name('秋月改')))
    await waitFor(() => expect(getSearch()).toBeVisible())
    const box = dialog.getBoundingClientRect()
    const onTop = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)
    expect(getSearch()?.contains(onTop)).toBe(true)
    // Escape dismisses the search alone
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(getSearch()).toBeNull())
    expect(dialog).toBeVisible()
  },
  render: (args) => (
    <AppArea id="poi-app-area">
      <Frame>
        <TaskPanel {...args} />
      </Frame>
      <GlobalSearch />
    </AppArea>
  ),
} satisfies Story

export const OverflowManyQuests = {
  parameters: {
    portState: overflowPortState,
  },
  play: async ({ canvasElement }) => {
    expect(canvasElement.querySelectorAll('.task-item')).toHaveLength(overflowTitles.length)
    expect(canvasElement.querySelectorAll('.quest-progress')).toHaveLength(overflowTitles.length)

    const scroller = canvasElement.querySelector('.task-card > div')
    expect(scroller).toBeInstanceOf(HTMLElement)
    if (!(scroller instanceof HTMLElement)) return
    await waitFor(() => {
      expect(scroller.scrollHeight).toBeGreaterThan(scroller.clientHeight)
    })
    scroller.scrollTop = scroller.scrollHeight
    await waitFor(() => expect(scroller.scrollTop).toBeGreaterThan(0))

    const lastTitle = overflowTitles[overflowTitles.length - 1]
    expect(await within(canvasElement).findByText(lastTitle)).toBeVisible()
  },
  render: (args) => (
    <OverflowFrame>
      <TaskPanel {...args} />
    </OverflowFrame>
  ),
} satisfies Story

export const EditableMode = {
  args: {
    editable: true,
  },
  parameters: {
    portState: mixedPortState,
  },
  play: async ({ canvasElement }) => {
    const card = canvasElement.querySelector('.task-card')
    expect(card).toBeInstanceOf(HTMLElement)
    expect(card).toHaveClass('bp6-interactive')
    expect(card).toHaveClass('bp6-elevation-2')
    expect(canvasElement.querySelectorAll('.task-item')).toHaveLength(8)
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

const materialGoals: QuestGoalTable = {
  689: {
    fuzzy: true,
    'destory_item@艦上戦闘機': {
      description: '廃棄 - 艦上戦闘機',
      slotitemType2: [6],
      required: 4,
    },
    'material_stock@ボーキサイト': {
      description: '準備 - ボーキサイト',
      useitemId: 34,
      required: 3000,
    },
    'material_stock@熟練搭乗員': { description: '準備 - 熟練搭乗員', useitemId: 70, required: 1 },
  },
}
const materialRecords: Record<number, QuestRecord> = {
  689: {
    id: 689,
    'destory_item@艦上戦闘機': { count: 2, description: '廃棄 - 艦上戦闘機', required: 4 },
    'material_stock@ボーキサイト': {
      count: 1234,
      description: '準備 - ボーキサイト',
      required: 3000,
    },
    'material_stock@熟練搭乗員': { count: 1, description: '準備 - 熟練搭乗員', required: 1 },
  },
}

/** Materials are shown in full, but each weighs one step in the quest's own count. */
export const QuestWithMaterials = {
  parameters: {
    portState: createPresetPortState({
      info: {
        quests: {
          activeCapacity: 5,
          activeNum: 1,
          activeQuests: {
            689: {
              detail: createMockQuest({
                api_category: 6,
                api_detail: '「艦戦」x4を廃棄、熟練搭乗員x1、ボーキサイト3,000を準備せよ！',
                api_no: 689,
                api_progress_flag: 0,
                api_state: 2,
                api_title: '戦闘機隊戦力の拡充',
              }),
              time: NOW,
            },
          },
          questGoals: materialGoals,
          records: materialRecords,
        },
      },
    }),
  },
  play: async ({ canvasElement }) => {
    const row = await getQuestRow(within(canvasElement), '戦闘機隊戦力の拡充')
    const tag = getProgressTag(row)
    expect(tag).toHaveTextContent('3 / 6')
    await userEvent.click(tag)
    const dialog = await within(document.body).findByRole('dialog')
    await waitFor(() => expect(within(dialog).getByText('1,234 / 3,000')).toBeVisible())
    expect(dialog).toHaveTextContent(i18next.t('data:準備 - ボーキサイト'))
  },
  render: (args) => (
    <AppArea id="poi-app-area">
      <TaskPanel {...args} />
    </AppArea>
  ),
} satisfies Story
