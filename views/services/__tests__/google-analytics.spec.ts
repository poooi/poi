import { createStore } from 'redux'
import { afterEach, describe, expect, it, vi } from 'vitest'

interface MemberState {
  info: { basic: { api_member_id?: string } }
}

interface MemberAction {
  type: string
  id?: string
}

const makeMemberStore = (initialMemberId?: string) =>
  createStore<MemberState, MemberAction>(
    (state = { info: { basic: { api_member_id: initialMemberId } } }, action) => {
      if (action.type !== 'set-member') return state
      return { info: { basic: { api_member_id: action.id } } }
    },
  )

const loadService = async (initialMemberId?: string) => {
  vi.resetModules()
  vi.useFakeTimers()

  const store = makeMemberStore(initialMemberId)
  const getStore = vi.fn((path: string) =>
    path === 'info.basic.api_member_id' ? store.getState().info.basic.api_member_id : undefined,
  )
  const setUserId = vi.fn()
  const remoteRequire = vi.fn(() => ({ setUserId }))
  let unload: (() => void) | undefined
  const addEventListener = vi.fn((type: string, listener: () => void) => {
    if (type === 'unload') unload = listener
  })

  vi.stubGlobal('window', { addEventListener })
  vi.doMock('@electron/remote', () => ({ require: remoteRequire }))
  vi.doMock('views/create-store', () => ({ store, getStore }))

  await import('../google-analytics')

  return {
    remoteRequire,
    setUserId,
    store,
    triggerUnload: () => unload?.(),
  }
}

describe('google analytics service', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.doUnmock('@electron/remote')
    vi.doUnmock('views/create-store')
  })

  it('does not load the main-process collector during module evaluation', async () => {
    const { remoteRequire } = await loadService()

    expect(remoteRequire).not.toHaveBeenCalled()
  })

  it('loads the collector lazily when a member id is reported', async () => {
    const { remoteRequire, setUserId, store } = await loadService()

    store.dispatch({ type: 'set-member', id: '12345' })

    expect(remoteRequire).toHaveBeenCalledTimes(1)
    expect(remoteRequire).toHaveBeenCalledWith('./lib/analytics')
    expect(setUserId).toHaveBeenCalledWith('12345')
  })

  it('reports an existing member id after a non-blocking turn', async () => {
    const { remoteRequire, setUserId } = await loadService('54321')

    expect(remoteRequire).not.toHaveBeenCalled()

    vi.runAllTimers()

    expect(remoteRequire).toHaveBeenCalledTimes(1)
    expect(setUserId).toHaveBeenCalledWith('54321')
  })

  it('uses the latest member id when it changes before the deferred report', async () => {
    const { setUserId, store } = await loadService('111')

    store.dispatch({ type: 'set-member', id: '222' })
    vi.runAllTimers()

    expect(setUserId).toHaveBeenCalledTimes(1)
    expect(setUserId).toHaveBeenCalledWith('222')
  })

  it('releases the observer and pending report on unload', async () => {
    const { remoteRequire, setUserId, store, triggerUnload } = await loadService('111')

    triggerUnload()
    vi.runAllTimers()
    store.dispatch({ type: 'set-member', id: '222' })

    expect(remoteRequire).not.toHaveBeenCalled()
    expect(setUserId).not.toHaveBeenCalled()
  })
})
