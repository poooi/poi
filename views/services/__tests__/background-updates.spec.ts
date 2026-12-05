import { beforeEach, describe, expect, it, vi } from 'vitest'

const { updateFcdMock, updateWctfDbMock, ensureWctfDbDirsMock, getStoreMock, dispatchMock } =
  vi.hoisted(() => ({
    updateFcdMock: vi.fn(() => Promise.resolve()),
    updateWctfDbMock: vi.fn(() => Promise.resolve()),
    ensureWctfDbDirsMock: vi.fn(() => Promise.resolve()),
    getStoreMock: vi.fn((path?: string) => {
      if (path === 'fcd.version') return { questgoal: '2024/01/01/00' }
      if (path === 'wctf.version') return '1.2.3'
      return undefined
    }),
    dispatchMock: vi.fn(),
  }))

vi.mock('views/services/fcd-wctf-update', () => ({
  updateFcd: updateFcdMock,
  updateWctfDb: updateWctfDbMock,
  ensureWctfDbDirs: ensureWctfDbDirsMock,
}))

vi.mock('views/create-store', () => ({
  getStore: getStoreMock,
  dispatch: dispatchMock,
}))

import * as backgroundUpdates from '../background-updates'

const { BACKGROUND_UPDATE_DELAY_MS } = backgroundUpdates

const flushUntil = async (predicate: () => boolean, maxTicks = 20): Promise<void> => {
  for (let i = 0; i < maxTicks && !predicate(); i++) {
    await Promise.resolve()
    vi.advanceTimersByTime(0)
  }
}

describe('background update service', () => {
  beforeEach(() => {
    updateFcdMock.mockClear()
    updateWctfDbMock.mockClear()
    ensureWctfDbDirsMock.mockClear()
    backgroundUpdates.resetBackgroundUpdateServiceForTests()
  })

  it('refreshes fcd and wctf-db from the current store versions', async () => {
    await backgroundUpdates.runBackgroundUpdates()

    expect(updateFcdMock).toHaveBeenCalledWith(dispatchMock, {
      version: { questgoal: '2024/01/01/00' },
    })
    expect(ensureWctfDbDirsMock).toHaveBeenCalledTimes(1)
    expect(updateWctfDbMock).toHaveBeenCalledWith(dispatchMock, { version: '1.2.3' })
  })

  it('schedules the refresh after the configured delay and only once', async () => {
    vi.useFakeTimers()
    try {
      backgroundUpdates.startBackgroundUpdateService()
      expect(updateFcdMock).not.toHaveBeenCalled()
      expect(updateWctfDbMock).not.toHaveBeenCalled()

      vi.advanceTimersByTime(BACKGROUND_UPDATE_DELAY_MS)
      await flushUntil(() => updateFcdMock.mock.calls.length > 0)
      expect(updateFcdMock).toHaveBeenCalledTimes(1)
      expect(updateWctfDbMock).toHaveBeenCalledTimes(1)

      // Calling it again (e.g. a second services import) is a no-op.
      backgroundUpdates.startBackgroundUpdateService()
      vi.advanceTimersByTime(BACKGROUND_UPDATE_DELAY_MS)
      await flushUntil(() => updateFcdMock.mock.calls.length > 1)
      expect(updateFcdMock).toHaveBeenCalledTimes(1)
    } finally {
      vi.useRealTimers()
    }
  })
})
