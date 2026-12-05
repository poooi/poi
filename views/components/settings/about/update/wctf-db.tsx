import { Button, Intent } from '@blueprintjs/core'
import { get } from 'lodash'
import React, { useState, useCallback, useSyncExternalStore } from 'react'
import { Trans } from 'react-i18next'
import { useDispatch, useSelector } from 'react-redux'
import { getStore } from 'views/create-store'
import { isWctfUpdating, subscribeWctfUpdating, updateWctfDb } from 'views/services/fcd-wctf-update'
import { wctfSelector } from 'views/utils/selectors'

export const WctfDB = () => {
  const dispatch = useDispatch()
  const version = String(get(useSelector(wctfSelector), 'version', '0.0.0'))
  const [updating, setUpdating] = useState(false)
  // A background install may already own the wctf-db prefix.
  const backgroundUpdating = useSyncExternalStore(
    subscribeWctfUpdating,
    isWctfUpdating,
    isWctfUpdating,
  )
  const busy = updating || backgroundUpdating

  const updateDB = useCallback(
    async (force = false) => {
      setUpdating(true)
      try {
        // Read the store version when the queued operation actually runs, so a
        // manual force-reload behind a background install sees its result.
        await updateWctfDb(dispatch, {
          version: () => String(getStore('wctf.version') ?? '0.0.0'),
          force,
        })
      } finally {
        setUpdating(false)
      }
    },
    [dispatch],
  )

  return (
    <>
      {version}{' '}
      <Button minimal onClick={() => void updateDB(true)} disabled={busy} intent={Intent.PRIMARY}>
        <Trans>setting:Update</Trans>
      </Button>
    </>
  )
}
