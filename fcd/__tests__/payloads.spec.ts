import type { QuestGoalTable } from 'views/redux/info/quests'

import CSON from 'cson'
import fs from 'fs'
import path from 'path'
import { describeQuestGoals } from 'views/redux/info/quests/description'
import { legacyQuestGoals } from 'views/redux/info/quests/legacy'
import { DEFAULT_SELECTOR_TABLES } from 'views/utils/game-selector/tables'
import { describe, it, expect } from 'vitest'

/**
 * `fcd/build.js` mirrors each source into `assets/data/fcd/<name>.json`. If a source
 * is edited without re-running the build, the committed payload goes stale — and a
 * stale payload is not harmless: poi layers the delivered table over the bundled
 * data, so a quest fix in the cson can lose to the payload it should have produced.
 * Run `node fcd/build.js` and commit the result when this fails.
 */
const ROOT = path.resolve(import.meta.dirname, '..', '..')

const PAYLOADS: Array<{ name: string; source: string }> = [
  { name: 'questgoal2', source: 'assets/data/quest_goal/' },
  { name: 'questgoal', source: 'assets/data/quest_goal/' },
  { name: 'shiptag', source: 'fcd/shiptag.cson' },
  { name: 'map', source: 'fcd/map.json' },
  { name: 'shipavatar', source: 'fcd/shipavatar.json' },
  { name: 'gameselector', source: 'views/utils/game-selector/tables.ts' },
]

interface Payload {
  meta: { name?: unknown; version?: unknown }
  data: unknown
}

const isTable = (value: unknown): value is QuestGoalTable =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isPayload = (value: unknown): value is Payload =>
  typeof value === 'object' && value !== null && 'meta' in value && 'data' in value

const readFile = (relative: string): unknown => {
  const text = fs.readFileSync(path.join(ROOT, relative), 'utf-8')
  // CSON returns parse errors instead of throwing them
  const parsed: unknown = relative.endsWith('.cson') ? CSON.parse(text) : JSON.parse(text)
  if (parsed instanceof Error) throw parsed
  return parsed
}

// A directory source (trailing slash) is merged file by file, as fcd/build.js does.
const read = (relative: string): unknown => {
  if (!relative.endsWith('/')) return readFile(relative)
  const merged: Record<string, unknown> = {}
  const files = fs
    .readdirSync(path.join(ROOT, relative))
    .filter((file) => file.endsWith('.cson'))
    .sort()
  for (const file of files) {
    const table = readFile(relative + file)
    if (typeof table !== 'object' || table === null)
      throw new Error(`${relative}${file} is not a table`)
    Object.assign(merged, table)
  }
  return merged
}

describe('assets/data/fcd payloads are in step with their sources', () => {
  it.each(PAYLOADS)('$name.json matches $source', ({ name, source }) => {
    const payload = read(`assets/data/fcd/${name}.json`)
    if (!isPayload(payload)) throw new Error(`assets/data/fcd/${name}.json has no meta/data`)
    expect(payload.meta).toMatchObject({ name, version: expect.any(String) })
    const expected =
      name === 'gameselector'
        ? DEFAULT_SELECTOR_TABLES
        : (() => {
            const data = read(source)
            // fcd/build.js fills in the subgoal descriptions the goal files leave out
            if (!name.startsWith('questgoal') || !isTable(data)) return data
            const described = describeQuestGoals(data)
            return name === 'questgoal' ? legacyQuestGoals(described) : described
          })()
    expect(
      payload.data,
      `assets/data/fcd/${name}.json is out of sync with ${source}; run \`node fcd/build.js\` to regenerate`,
    ).toEqual(expected)
  })

  it('meta.json lists every payload', () => {
    const dir = path.join(ROOT, 'assets/data/fcd')
    const files = fs.readdirSync(dir).filter((file) => file !== 'meta.json')
    const meta: unknown = JSON.parse(fs.readFileSync(path.join(dir, 'meta.json'), 'utf-8'))
    if (!Array.isArray(meta)) throw new Error('meta.json is not an array')
    const names = meta.map((entry) =>
      typeof entry === 'object' && entry !== null && 'name' in entry ? entry.name : undefined,
    )
    expect(names.sort()).toEqual(files.map((file) => file.replace('.json', '')).sort())
  })
})
