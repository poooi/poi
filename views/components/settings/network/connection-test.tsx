import type { FC } from 'react'

import { Button, Intent } from '@blueprintjs/core'
import React, { useCallback, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { SettingRow } from 'views/components/settings/components/setting-row'

import { settingEntryAnchor } from '../schema-types'
import { NETWORK_ENTRY } from './schema'

enum ErrorMessage {
  ConnectionError = 'could not connect',
  TimeoutError = 'network timeout',
}

const timeout = (): Promise<void> =>
  new Promise((_, reject) => {
    setTimeout(() => reject(new Error(ErrorMessage.TimeoutError)), 15 * 1000)
  })

export const ConnectionTest: FC = () => {
  const [loading, setLoading] = useState(false)
  const { t } = useTranslation('setting')
  const controller = useRef<AbortController | undefined>(undefined)

  const connect = useCallback(async () => {
    controller.current = new AbortController()
    const resp = await fetch('https://www.google.com/gen_204', {
      signal: controller.current.signal,
    })
    if (resp.ok && resp.status === 204) {
      return Promise.resolve()
    } else {
      throw new Error(ErrorMessage.ConnectionError)
    }
  }, [])

  const test = useCallback(async () => {
    setLoading(true)
    try {
      await Promise.race([connect(), timeout()])
      window.toast(t('Your connection looks good'), {
        type: 'success',
        title: t('Connection test'),
      })
    } catch (e) {
      console.error(e)
      window.toast(t('connection-test-failure-message'), {
        type: 'error',
        title: t('Connection test'),
      })
    } finally {
      controller.current?.abort?.()
      setLoading(false)
    }
  }, [connect, t])

  return (
    <SettingRow
      id={settingEntryAnchor(NETWORK_ENTRY.connectionTest)}
      description={t('connection-test-description')}
    >
      <Button
        intent={Intent.PRIMARY}
        variant="outlined"
        onClick={test}
        loading={loading}
        disabled={loading}
      >
        {t('Start testing')}
      </Button>
    </SettingRow>
  )
}
