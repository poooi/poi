import { Button, Classes, Intent } from '@blueprintjs/core'
import * as remote from '@electron/remote'
import { remove } from 'fs-extra'
import { join } from 'path'
import React, { useState, useEffect, useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { FolderPickerConfig } from 'views/components/settings/components/folder-picker'
import { IntegerConfig } from 'views/components/settings/components/integer'
import { Section } from 'views/components/settings/components/section'
import { SettingRow } from 'views/components/settings/components/setting-row'
import { toggleModal } from 'views/env-parts/modal'

import { settingEntryAnchor } from '../schema-types'
import { ADVANCED_ENTRY } from './schema'

declare const APPDATA_PATH: string

const { session } = remote

const _rawCachePath = remote.getGlobal('DEFAULT_CACHE_PATH')
const defaultCachePath = typeof _rawCachePath === 'string' ? _rawCachePath : ''

const MEGABYTE = 1048576

export const StorageConfig = () => {
  const { t } = useTranslation('setting')
  const [cacheSize, setCacheSize] = useState(0)

  const handleUpdateCacheSize = useCallback(async () => {
    setCacheSize(await session.defaultSession.getCacheSize())
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks-js/set-state-in-effect
    handleUpdateCacheSize().catch(() => null)
    const cycle = setInterval(handleUpdateCacheSize, 6000000)
    return () => clearInterval(cycle)
  }, [handleUpdateCacheSize])

  const notifyDone = (title: string) => {
    window.toast(t('Success!'), { type: 'success', title })
  }

  /** Every clear action is irreversible, so each one asks first. */
  const confirmThen = (title: string, content: string, action: () => void) => {
    toggleModal(title, content, [
      { name: t('others:Confirm'), func: action, intent: Intent.WARNING },
    ])
  }

  const clearCookies = () => {
    void remove(join(APPDATA_PATH, 'Cookies')).catch(() => null)
    void remove(join(APPDATA_PATH, 'Cookies-journal')).catch(() => null)
    void remote
      .getCurrentWebContents()
      .session.clearStorageData({ storages: ['cookies'] })
      .then(() => notifyDone(t('Delete cookies')))
  }

  const clearCache = () => {
    void remote
      .getCurrentWebContents()
      .session.clearCache()
      .then(() => {
        notifyDone(t('Delete cache'))
        return handleUpdateCacheSize()
      })
  }

  const revokeCerts = () => {
    config.set('poi.misc.trustedCerts', [])
    config.set('poi.misc.untrustedCerts', [])
    notifyDone(t('Revoke trusted / ignored certificates'))
  }

  return (
    <Section title={t('Storage')}>
      <SettingRow
        id={settingEntryAnchor(ADVANCED_ENTRY.currentCacheSize)}
        label={t('Current cache size')}
        description={`${Math.round(cacheSize / MEGABYTE)} MB`}
      >
        <Button
          variant="minimal"
          intent={Intent.PRIMARY}
          onClick={() => void handleUpdateCacheSize()}
        >
          {t('Update')}
        </Button>
      </SettingRow>

      <SettingRow
        id={settingEntryAnchor(ADVANCED_ENTRY.maxCacheSize)}
        label={t('Maximum cache size')}
      >
        <IntegerConfig
          clampValueOnBlur
          min={0}
          max={20480}
          configName="poi.misc.cache.size"
          defaultValue={640}
        />
        <span className={Classes.TEXT_MUTED}>MB</span>
      </SettingRow>

      <SettingRow
        id={settingEntryAnchor(ADVANCED_ENTRY.thirdPartyCache)}
        label={t('3rd party cache')}
        stacked
      >
        <FolderPickerConfig
          label={t('3rd party cache')}
          configName="poi.misc.cache.path"
          defaultValue={defaultCachePath}
        />
      </SettingRow>

      <SettingRow
        id={settingEntryAnchor(ADVANCED_ENTRY.clearStorage)}
        label={t('Clear')}
        description={t('If connection error occurs frequently, delete both of them')}
        stacked
      >
        <Button
          variant="outlined"
          intent={Intent.WARNING}
          onClick={() =>
            confirmThen(t('Delete cookies'), t('confirm-delete-cookies'), clearCookies)
          }
        >
          {t('Delete cookies')}…
        </Button>
        <Button
          variant="outlined"
          intent={Intent.WARNING}
          onClick={() => confirmThen(t('Delete cache'), t('confirm-delete-cache'), clearCache)}
        >
          {t('Delete cache')}…
        </Button>
        <Button
          variant="outlined"
          intent={Intent.WARNING}
          onClick={() =>
            confirmThen(
              t('Revoke trusted / ignored certificates'),
              t('confirm-revoke-certificates'),
              revokeCerts,
            )
          }
        >
          {t('Revoke trusted / ignored certificates')}…
        </Button>
      </SettingRow>
    </Section>
  )
}
