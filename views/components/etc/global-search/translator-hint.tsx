import type { RootState } from 'views/redux/reducer-factory'

import { Button } from '@blueprintjs/core'
import React from 'react'
import { useTranslation } from 'react-i18next'
import { useSelector } from 'react-redux'
import { ContextMenuHint } from 'views/components/etc/context-menu-hint'
import {
  openSettingsPage,
  pluginRowAnchor,
  SETTINGS_TAB_PLUGINS,
} from 'views/components/settings/navigation'
import { config } from 'views/env'

import { isTranslatorInstalled, TRANSLATOR_PACKAGE } from './translator-status'

const HINT_DISMISSED_CONFIG = 'poi.misc.translatorSearchHintDismissed'

/**
 * Points at poi-plugin-translator while it is missing: ship and equipment
 * names are only searchable in English, Chinese and Korean through it. The
 * button leaves the search for the plugin's row on the plugins page, where it
 * can be installed.
 */
export const TranslatorSearchHint = ({ onNavigate }: { onNavigate: () => void }) => {
  const { t } = useTranslation('main')
  const installed = useSelector((state: RootState) => isTranslatorInstalled(state.plugins))
  const dismissed = useSelector(
    (state: RootState) => state.config?.poi?.misc?.translatorSearchHintDismissed ?? false,
  )
  if (installed) return null

  return (
    <ContextMenuHint
      className="global-search-translator-hint"
      text={t('main:Install the Translator plugin to search by English, Chinese or Korean names')}
      dismissed={dismissed}
      onDismiss={() => config.set(HINT_DISMISSED_CONFIG, true)}
      action={
        <Button
          small
          minimal
          intent="primary"
          icon="share"
          onClick={() => {
            onNavigate()
            openSettingsPage({
              tabId: SETTINGS_TAB_PLUGINS,
              anchor: pluginRowAnchor(TRANSLATOR_PACKAGE),
            })
          }}
        >
          {t('main:Show in plugins')}
        </Button>
      }
    />
  )
}
