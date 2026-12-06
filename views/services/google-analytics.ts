// Renderer half of the GA4 integration: the admiral's member id only exists in the
// renderer store, so we watch it here and hand it to the main-process collector.
// All transport lives in lib/analytics.ts.
import type * as analyticsType from 'lib/analytics'

import * as remote from '@electron/remote'
import { observer, observe } from 'redux-observers'
import { store, getStore } from 'views/create-store'

// Loading `lib/analytics` pulls in the main-process collector and its transport.
// Keep that out of renderer module evaluation; only the first member-id report
// needs it.
let analytics: typeof analyticsType | undefined
let latestMemberId: string | undefined
let pendingInitialReport: ReturnType<typeof setTimeout> | undefined
let unloaded = false

const getAnalytics = (): typeof analyticsType => {
  if (!analytics) {
    const loaded: typeof analyticsType = remote.require('./lib/analytics')
    analytics = loaded
    return loaded
  }
  return analytics
}

const reportMemberId = (memberId: string | undefined): void => {
  getAnalytics().setUserId(memberId)
}

const handleMemberIdChange = (memberId: string | undefined): void => {
  latestMemberId = memberId
  if (pendingInitialReport !== undefined) {
    clearTimeout(pendingInitialReport)
    pendingInitialReport = undefined
  }
  if (!unloaded) {
    reportMemberId(latestMemberId)
  }
}

const memberIdObserver = observer(
  (state: { info: { basic: { api_member_id?: string } } }) => state.info.basic.api_member_id,
  (dispatch, current: string | undefined) => handleMemberIdChange(current),
)

const unsubscribeMemberIdObserver = observe(store, [memberIdObserver])

// The store may already be populated when this service loads (plugin reload, devtools
// reload), in which case the observer would not fire for the existing value. Report it
// after the current turn so module evaluation stays non-blocking; if the id changes
// before then, the observer has already reported the latest value.
const initialMemberId = getStore('info.basic.api_member_id')
if (initialMemberId) {
  latestMemberId = String(initialMemberId)
  pendingInitialReport = setTimeout(() => {
    pendingInitialReport = undefined
    if (!unloaded) {
      reportMemberId(latestMemberId)
    }
  }, 0)
}

window.addEventListener('unload', () => {
  unloaded = true
  unsubscribeMemberIdObserver()
  if (pendingInitialReport !== undefined) {
    clearTimeout(pendingInitialReport)
    pendingInitialReport = undefined
  }
})
