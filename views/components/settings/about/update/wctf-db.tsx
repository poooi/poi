import { Button, Intent } from '@blueprintjs/core'
import { get } from 'lodash'
import React, { useState, useCallback } from 'react'
import { Trans } from 'react-i18next'
import { useDispatch, useSelector } from 'react-redux'
import { updateWctfDb } from 'views/services/fcd-wctf-update'
import { wctfSelector } from 'views/utils/selectors'

export const WctfDB = () => {
  const dispatch = useDispatch()
  const version = String(get(useSelector(wctfSelector), 'version', '0.0.0'))
  const [updating, setUpdating] = useState(false)

  const updateDB = useCallback(
    async (force = false) => {
      setUpdating(true)
      try {
        await updateWctfDb(dispatch, { version, force })
      } finally {
        setUpdating(false)
      }
    },
    [dispatch, version],
  )

  return (
    <>
      {version}{' '}
      <Button
        minimal
        onClick={() => void updateDB(true)}
        disabled={updating}
        intent={Intent.PRIMARY}
      >
        <Trans>setting:Update</Trans>
      </Button>
    </>
  )
}
