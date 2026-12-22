import { HTMLSelect } from '@blueprintjs/core'
import { each, map } from 'lodash'
import React from 'react'
import { useTranslation } from 'react-i18next'
import i18next from 'views/env-parts/i18next'

import { Section } from '../components/section'
import { SettingRow } from '../components/setting-row'
import { useConfig } from '../components/use-config'

const COLORBLIND_FILTERS = [
  'none',
  'protanopia',
  'protanomaly',
  'deuteranopia',
  'deuteranomaly',
  'tritanopia',
  'tritanomaly',
  'achromatopsia',
  'achromatomaly',
]

const setWindowI18nLng = (language: string) => {
  each(i18next.options.ns, (ns) => {
    window.i18n[ns].fixedT = i18next.getFixedT(language, ns)
  })
}

export const LanguageConfig = () => {
  const { t } = useTranslation('setting')
  const language = useConfig('poi.misc.language', String(window.language))
  const colorblindFilter = useConfig('poi.appearance.colorblindFilter', 'none')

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
      <SettingRow label={t('Language')} labelFor="setting-language" configName="poi.misc.language">
        <HTMLSelect id="setting-language" value={language} onChange={handleSetLanguage}>
          {map(window.LOCALES, (lng) => (
            <option value={lng.locale} key={lng.locale}>
              {lng.lng}
            </option>
          ))}
        </HTMLSelect>
      </SettingRow>
      <SettingRow
        label={t('Color blind mode')}
        labelFor="setting-colorblind-filter"
        description={t('colorblind-filter-description')}
        configName="poi.appearance.colorblindFilter"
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
