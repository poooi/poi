import fs from 'fs'
import path from 'path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { QuestGoalTable } from '../quests'

import {
  bundledQuestGoalsVersion,
  loadBundledQuestGoals,
  mergeQuestGoals,
  resetBundledQuestGoals,
} from '../quests/goals'

const { parseCSONFile } = vi.hoisted(() => ({
  parseCSONFile: vi.fn((): unknown => {
    throw new Error('CSON must not load on the compiled startup path')
  }),
}))

vi.mock('../quests/cson', () => ({ loadCSON: () => ({ parseCSONFile }) }))

const compiledEntryPath = path.join(ROOT, 'views', 'env.js')
const payloadPath = path.join(ROOT, 'assets', 'data', 'fcd', 'questgoal2.json')

interface Payload {
  meta: { version: string }
  data: QuestGoalTable
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isQuestGoalTable = (value: unknown): value is QuestGoalTable =>
  isRecord(value) && Object.values(value).every((goal) => isRecord(goal))

const readPayload = (): Payload => {
  const parsed: unknown = JSON.parse(fs.readFileSync(payloadPath, 'utf-8'))
  if (!isRecord(parsed) || !isRecord(parsed.meta) || !isQuestGoalTable(parsed.data)) {
    throw new Error('questgoal2.json has no meta/data')
  }
  if (typeof parsed.meta.version !== 'string') throw new Error('questgoal2.json has no version')
  return {
    meta: { version: parsed.meta.version },
    // describeQuestGoals fills the generated descriptions in the payload already.
    data: parsed.data,
  }
}

const mockHost = (compiled: boolean, payloadExists = true): void => {
  const existsSync = fs.existsSync
  vi.spyOn(fs, 'existsSync').mockImplementation((file) =>
    String(file) === compiledEntryPath
      ? compiled
      : String(file) === payloadPath
        ? payloadExists
        : existsSync(file),
  )
}

const bundledFromFiles: QuestGoalTable = {
  201: { type: 1, battle_win: { description: '勝利', required: 1, init: 0 } },
}

beforeEach(() => {
  resetBundledQuestGoals()
  parseCSONFile.mockReset()
  parseCSONFile.mockImplementation(() => {
    throw new Error('CSON must not load on the compiled startup path')
  })
})

afterEach(() => {
  vi.restoreAllMocks()
  resetBundledQuestGoals()
})

describe('compiled quest goals', () => {
  it('reads the generated payload without loading CSON', () => {
    const payload = readPayload()
    mockHost(true)

    const goals = loadBundledQuestGoals()

    expect(parseCSONFile).not.toHaveBeenCalled()
    expect(goals).toEqual(payload.data)
    // both a generated and a written description survive the payload path
    expect(goals[303]?.practice?.description).toBe('演習')
    expect(goals[966]?.['reach_mapcell@74O']?.description).toBe('7-4-O 到達')
    expect(bundledQuestGoalsVersion()).toBe(payload.meta.version)
  })

  it('keeps the per-quest merge and version floor of the bundled table', () => {
    const payload = readPayload()
    mockHost(true)

    const correction = { type: 3 as const, practice_win: { required: 5, init: 0 } }
    expect(mergeQuestGoals({ 303: correction }, '1970/01/01/01')[303]).toEqual(payload.data[303])
    expect(mergeQuestGoals({ 303: correction })[303]).toEqual({
      ...correction,
      practice_win: { description: '演習勝利', required: 5, init: 0 },
    })
  })

  it('falls back to the cson files when a compiled host has no payload', () => {
    mockHost(true, false)
    parseCSONFile.mockReturnValue(bundledFromFiles)

    expect(loadBundledQuestGoals()).toEqual(bundledFromFiles)
    expect(parseCSONFile).toHaveBeenCalled()
  })

  it('keeps reading the cson files on a source host', () => {
    mockHost(false)
    parseCSONFile.mockReturnValue(bundledFromFiles)

    expect(loadBundledQuestGoals()).toEqual(bundledFromFiles)
    expect(parseCSONFile).toHaveBeenCalled()
  })
})
