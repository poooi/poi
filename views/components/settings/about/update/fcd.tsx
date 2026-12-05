import type { RootState } from 'views/redux/reducer-factory'

import { Button, Intent, Tooltip } from '@blueprintjs/core'
import { entries, map, max, values } from 'lodash'
import React, { useState, useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { useDispatch, useSelector } from 'react-redux'
import {
  InfoTooltip,
  InfoTooltipEntry,
  InfoTooltipItem,
} from 'views/components/etc/styled-components'
import { updateFcd } from 'views/services/fcd-wctf-update'

export const FCD = () => {
  const { t } = useTranslation('setting')
  const dispatch = useDispatch()
  const version = useSelector((state: RootState) => state.fcd.version ?? {})
  const [updating, setUpdating] = useState(false)

  const updateData = useCallback(
    async (cacheMode = 'default') => {
      setUpdating(true)
      try {
        await updateFcd(dispatch, { version, cacheMode })
      } finally {
        setUpdating(false)
      }
    },
    [dispatch, version],
  )

  return (
    <>
      <Tooltip
        content={
          <InfoTooltip className="info-tooltip">
            {map(entries(version), ([name, ver]) => (
              <InfoTooltipEntry key={name} className="info-tooltip-entry">
                <InfoTooltipItem className="info-tooltip-item">{name}</InfoTooltipItem>
                <span>{ver}</span>
              </InfoTooltipEntry>
            ))}
          </InfoTooltip>
        }
      >
        {max(values(version)) ?? t('Unknown')}
      </Tooltip>{' '}
      <Button
        minimal
        onClick={() => void updateData('reload')}
        disabled={updating}
        intent={Intent.PRIMARY}
      >
        {t('Update')}
      </Button>
    </>
  )
}
