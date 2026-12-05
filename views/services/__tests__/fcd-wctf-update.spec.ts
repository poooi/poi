import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { installPackageMock, getNpmConfigMock } = vi.hoisted(() => ({
  installPackageMock: vi.fn(() => Promise.resolve()),
  getNpmConfigMock: vi.fn(() => ({
    registry: 'https://registry.example.invalid/',
    prefix: '/tmp/wctf-db',
  })),
}))

vi.mock('views/services/plugin-manager/npm-utils', () => ({
  installPackage: installPackageMock,
  getNpmConfig: getNpmConfigMock,
}))

vi.mock('views/env', () => ({
  ROOT: '/tmp/poi-root',
}))

const DB_ROOT = '/tmp/appdata/wctf-db'
const DB_FILE_PATH = `${DB_ROOT}/node_modules/whocallsthefleet-database/db`
const LATEST_URL = 'https://registry.example.invalid/whocallsthefleet-database/latest'

const { readJSONMock, readFileMock, ensureDirMock, globSyncMock } = vi.hoisted(() => ({
  readJSONMock: vi.fn(),
  readFileMock: vi.fn(),
  ensureDirMock: vi.fn(() => Promise.resolve()),
  globSyncMock: vi.fn(() => [] as string[]),
}))

vi.mock('fs-extra', () => ({
  default: {
    readJSON: readJSONMock,
    readFile: readFileMock,
    ensureDir: ensureDirMock,
  },
  readJSON: readJSONMock,
  readFile: readFileMock,
  ensureDir: ensureDirMock,
}))

vi.mock('glob', () => ({
  globSync: globSyncMock,
}))

import {
  ensureWctfDbDirs,
  updateFcd,
  updateWctfDb,
  type FetchLike,
  type FetchResponse,
} from '../fcd-wctf-update'

const jsonResponse = (body: unknown): FetchResponse => ({
  ok: true,
  json: () => Promise.resolve(body),
})

const fetchFrom = (routes: Record<string, unknown>): FetchLike =>
  vi.fn((url: string) =>
    url in routes ? Promise.resolve(jsonResponse(routes[url])) : Promise.reject(new Error(url)),
  )

describe('updateFcd', () => {
  beforeEach(() => {
    globSyncMock.mockReturnValue([])
  })

  it('dispatches a newer fcd payload from the first mirror', async () => {
    const dispatch = vi.fn()
    const fetchImpl = fetchFrom({
      'https://update.poi.moe/fcd/meta.json': [{ name: 'questgoal', version: '2025/01/01/00' }],
      'https://update.poi.moe/fcd/questgoal.json': { meta: { name: 'questgoal' } },
    })

    await updateFcd(dispatch, { fetchImpl, version: { questgoal: '2024/01/01/00' } })

    expect(dispatch).toHaveBeenCalledTimes(1)
    expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({ type: '@@updateFCD' }))
    expect(dispatch.mock.calls[0]?.[0]).toMatchObject({
      payload: { meta: { name: 'questgoal' } },
    })
  })

  it('does not dispatch when the mirror has nothing newer', async () => {
    const dispatch = vi.fn()
    const fetchImpl = fetchFrom({
      'https://update.poi.moe/fcd/meta.json': [{ name: 'questgoal', version: '2024/01/01/00' }],
    })

    await updateFcd(dispatch, { fetchImpl, version: { questgoal: '2024/01/01/00' } })

    expect(dispatch).not.toHaveBeenCalled()
  })
})

describe('updateWctfDb', () => {
  beforeEach(() => {
    installPackageMock.mockClear()
    readJSONMock.mockReset()
    readFileMock.mockReset()
    globSyncMock.mockReset()
  })

  it('installs the newer package and then loads the database', async () => {
    readJSONMock.mockResolvedValue({ version: '1.0.0' })
    readFileMock.mockResolvedValue(Buffer.from('{"id":1,"name":"test"}\n'))
    globSyncMock.mockReturnValue([`${DB_FILE_PATH}/ships.nedb`])

    const dispatch = vi.fn()
    const fetchImpl = fetchFrom({ [LATEST_URL]: { version: '2.0.0' } })

    await updateWctfDb(dispatch, { fetchImpl, version: '1.0.0' })

    expect(installPackageMock).toHaveBeenCalledWith(
      'whocallsthefleet-database',
      '2.0.0',
      expect.anything(),
    )
    expect(dispatch).toHaveBeenCalledWith(
      expect.objectContaining({
        type: '@@wctf-db-update',
        payload: expect.objectContaining({
          version: '1.0.0',
          ships: { 1: { id: 1, name: 'test' } },
        }),
      }),
    )
  })

  it('reloads the database on force without reinstalling when up to date', async () => {
    readJSONMock.mockResolvedValue({ version: '2.0.0' })
    readFileMock.mockResolvedValue(Buffer.from('{"id":2,"name":"fresh"}\n'))
    globSyncMock.mockReturnValue([`${DB_FILE_PATH}/ships.nedb`])

    const dispatch = vi.fn()
    const fetchImpl = fetchFrom({ [LATEST_URL]: { version: '2.0.0' } })

    await updateWctfDb(dispatch, { fetchImpl, version: '2.0.0', force: true })

    expect(installPackageMock).not.toHaveBeenCalled()
    expect(dispatch).toHaveBeenCalledWith(
      expect.objectContaining({
        type: '@@wctf-db-update',
        payload: expect.objectContaining({ ships: { 2: { id: 2, name: 'fresh' } } }),
      }),
    )
  })

  it('creates the local database directories', async () => {
    await ensureWctfDbDirs()

    const dbRoot = join(APPDATA_PATH, 'wctf-db')
    expect(ensureDirMock).toHaveBeenCalledWith(dbRoot)
    expect(ensureDirMock).toHaveBeenCalledWith(join(dbRoot, 'node_modules'))
  })
})
