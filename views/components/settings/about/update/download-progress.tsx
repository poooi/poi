import { ProgressBar, Intent } from '@blueprintjs/core'
import React, { useEffect, useSyncExternalStore } from 'react'
import { useTranslation } from 'react-i18next'
import { styled } from 'styled-components'
import {
  getDownloadProgress,
  startDownloadProgressService,
  subscribeDownloadProgress,
} from 'views/services/download-progress'

const Wrapper = styled.div`
  display: flex;
  white-space: nowrap;
  align-items: center;
`

const Indicator = styled.div`
  margin-left: 1em;
`

export const DownloadProgress = () => {
  const { t } = useTranslation('setting')
  // The service keeps the latest progress, so mounting this panel mid-download
  // renders the current state instead of starting from 0.
  const state = useSyncExternalStore(
    subscribeDownloadProgress,
    getDownloadProgress,
    getDownloadProgress,
  )

  useEffect(() => {
    startDownloadProgressService()
  }, [])

  const { percent, downloaded, bytesPerSecond, transferred, total } = state
  const isFinished = percent >= 100

  return state.percent > 0 ? (
    <Wrapper className="update-progress">
      <ProgressBar
        stripes={false}
        intent={isFinished ? Intent.SUCCESS : Intent.PRIMARY}
        value={percent / 100}
      />
      <Indicator>
        {downloaded
          ? t('Quit app and install updates')
          : isFinished
            ? t('Deploying, please wait')
            : `${Math.round(bytesPerSecond / 1024)} KB/s, ${Math.round(
                transferred / 1048576,
              )} / ${Math.round(total / 1048576)} MB`}
      </Indicator>
    </Wrapper>
  ) : null
}
