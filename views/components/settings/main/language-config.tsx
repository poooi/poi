import { HTMLSelect } from '@blueprintjs/core'
import { each, map } from 'lodash'
import React from 'react'
import { useTranslation } from 'react-i18next'
import i18next from 'views/env-parts/i18next'

import { Section } from '../components/section'
import { SettingRow } from '../components/setting-row'
import { useConfig } from '../components/use-config'
import { settingEntryAnchor } from '../schema-types'
import { COLORBLIND_FILTERS, GENERAL_ENTRY } from './schema'

const setWindowI18nLng = (language: string) => {
  each(i18next.options.ns, (ns) => {
    window.i18n[ns].fixedT = i18next.getFixedT(language, ns)
  })
}

export const LanguageConfig = () => {
  const { t } = useTranslation('setting')
  const language = useConfig('poi.misc.language', String(window.language))
  const storedColorblindFilter = useConfig('poi.appearance.colorblindFilter', 'none')
  const colorblindFilter =
    !storedColorblindFilter || storedColorblindFilter === 'null' ? 'none' : storedColorblindFilter

  const handleSetLanguage = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const next = e.currentTarget.value
    config.set('poi.misc.language', next)
    void i18next.changeLanguage(next)
    setWindowI18nLng(next)
  }

  const handleSetFilter = (e: React.ChangeEvent<HTMLSelectElement>) => {
    config.set('poi.appearance.colorblindFilter', e.currentTarget.value)
  }

  return (
    <Section title={t('Language & accessibility')}>
      <SettingRow
        id={settingEntryAnchor(GENERAL_ENTRY.language)}
        label={t('Language')}
        labelFor="setting-language"
      >
        <HTMLSelect id="setting-language" value={language} onChange={handleSetLanguage}>
          {map(window.LOCALES, (lng) => (
            <option value={lng.locale} key={lng.locale}>
              {lng.lng}
            </option>
          ))}
        </HTMLSelect>
      </SettingRow>
      <SettingRow
        id={settingEntryAnchor(GENERAL_ENTRY.colorblindFilter)}
        label={t('Color blind mode')}
        labelFor="setting-colorblind-filter"
        description={t('colorblind-filter-description')}
      >
        <HTMLSelect
          id="setting-colorblind-filter"
          value={colorblindFilter}
          onChange={handleSetFilter}
        >
          {map(COLORBLIND_FILTERS, (mode) => (
            <option value={mode} key={mode}>
              {t(`setting:${mode}`)}
            </option>
          ))}
        </HTMLSelect>
      </SettingRow>
    </Section>
  )
}
