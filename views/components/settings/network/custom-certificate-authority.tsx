import type { FileFilter } from 'electron'
import type { RootState } from 'views/redux/reducer-factory'

import { Button, Intent } from '@blueprintjs/core'
import assert from 'assert'
import { X509Certificate } from 'crypto'
import fs from 'fs-extra'
import React, { useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { useSelector } from 'react-redux'

import { FolderPickerConfig } from '../components/folder-picker'
import { SettingRow } from '../components/setting-row'
import { settingEntryAnchor } from '../schema-types'
import { NETWORK_ENTRY } from './schema'

const filters: FileFilter[] = [{ name: 'PEM', extensions: ['pem'] }]

export const CustomCertificateAuthority = () => {
  const { t } = useTranslation('setting')

  const value = useSelector(
    (state: RootState) => state.config?.poi?.network?.customCertificateAuthority ?? '',
  )

  const handleDelete = useCallback(() => {
    config.set('poi.network.customCertificateAuthority', '')
  }, [])

  const handleTest = useCallback(async () => {
    try {
      const ca = await fs.readFile(value, 'utf8')
      const cert = new X509Certificate(ca)
      assert(cert.ca)
      window.toast(t('setting:Certificate is valid'), {
        type: 'success',
        title: t('setting:Custom Certificate Authority test'),
      })
    } catch (e) {
      console.error(e)
      window.toast(t('setting:Certificate is invalid'), {
        type: 'error',
        title: t('setting:Custom Certificate Authority test'),
      })
    }
  }, [value, t])

  return (
    // the description already says it needs a restart, so no restart tag here
    <SettingRow
      id={settingEntryAnchor(NETWORK_ENTRY.customCa)}
      description={t('setting:custom-certificate-authority-description')}
      stacked
    >
      <FolderPickerConfig
        label={t('setting:Custom Certificate Authority')}
        configName="poi.network.customCertificateAuthority"
        isFolder={false}
        filters={filters}
        extraControl={
          value && (
            <>
              <Button intent={Intent.PRIMARY} variant="minimal" onClick={handleTest}>
                {t('setting:Test')}
              </Button>
              <Button intent={Intent.DANGER} variant="minimal" onClick={handleDelete}>
                {t('setting:Delete')}
              </Button>
            </>
          )
        }
      />
    </SettingRow>
  )
}
