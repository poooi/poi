import { HTMLSelect, Button, Intent, Position, Tooltip } from '@blueprintjs/core'
import themes from 'assets/data/theme.json'
import { shell } from 'electron'
import fs from 'fs-extra'
import { isIconSet } from 'lib/icon-set'
import { join } from 'path'
import React from 'react'
import { useTranslation } from 'react-i18next'
import { styled } from 'styled-components'
import { FolderPickerConfig } from 'views/components/settings/components/folder-picker'
import { Section } from 'views/components/settings/components/section'
import { SettingRow, SwitchRow } from 'views/components/settings/components/setting-row'
import { useConfig } from 'views/components/settings/components/use-config'
import { EXROOT } from 'views/env'
import { toggleModal } from 'views/env-parts/modal'
import { fileUrl } from 'views/utils/tools'

import { settingEntryAnchor } from '../schema-types'
import { TabAreaRow } from './layout-config'
import { DISPLAY_ENTRY, supportsVibrancy as checkSupportsVibrancy } from './schema'
import { ZoomRow } from './zooming-config'

const { openPath } = shell

const PreviewImage = styled.img`
  max-width: 30em;
  max-height: 15em;
`

const supportsVibrancy = checkSupportsVibrancy(process.platform)

const avatarType = [
  { name: 'setting:none', value: 'none' },
  { name: 'setting:Type', value: 'shiptype' },
  { name: 'data:Range', value: 'range' },
  { name: 'main:Ship tag', value: 'tag' },
  { name: 'data:Speed', value: 'speed' },
  { name: 'setting:Rarity', value: 'rarity' },
]

export const AppearanceConfig = () => {
  const { t } = useTranslation('setting')
  const theme = useConfig('poi.appearance.theme', 'dark')
  const vibrant = useConfig('poi.appearance.vibrant', 0)
  const background = useConfig('poi.appearance.background', '')

  const handleSetTheme = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const selectedTheme = e.target.value
    if (theme !== selectedTheme) {
      window.applyTheme(selectedTheme)
    }
  }

  const handleOpenCustomCss = () => {
    try {
      const d = join(EXROOT, 'hack', 'custom.css')
      fs.ensureFileSync(d)
      void openPath(d)
    } catch (_) {
      setTimeout(() => toggleModal(t('Edit custom CSS'), t('NoPermission'), []), 1500)
    }
  }

  const handleSetVibrancy = (e: React.ChangeEvent<HTMLSelectElement>) => {
    config.set('poi.appearance.vibrant', parseInt(e.target.value))
  }

  return (
    <Section title={t('Appearance')}>
      <SettingRow
        id={settingEntryAnchor(DISPLAY_ENTRY.theme)}
        label={t('Themes')}
        labelFor="setting-theme"
      >
        <HTMLSelect id="setting-theme" value={theme} onChange={handleSetTheme}>
          {themes.map((name) => (
            <option key={name} value={name}>
              {name[0].toUpperCase() + name.slice(1)}
            </option>
          ))}
        </HTMLSelect>
      </SettingRow>

      <SettingRow
        id={settingEntryAnchor(DISPLAY_ENTRY.background)}
        label={t('Background')}
        labelFor="setting-background"
      >
        <HTMLSelect id="setting-background" value={vibrant} onChange={handleSetVibrancy}>
          <option value={0}>{t('Default')}</option>
          {supportsVibrancy && <option value={1}>{t('Vibrance')}</option>}
          <option value={2}>{t('Custom background')}</option>
        </HTMLSelect>
      </SettingRow>

      {vibrant === 2 && (
        <SettingRow
          id={settingEntryAnchor(DISPLAY_ENTRY.customBackground)}
          label={t('Custom background')}
          indent
          stacked
        >
          <FolderPickerConfig
            label={t('Custom background')}
            configName="poi.appearance.background"
            defaultValue={''}
            isFolder={false}
            placeholder={t('No background image selected')}
            extraControl={
              <Tooltip
                disabled={!background}
                position={Position.BOTTOM_RIGHT}
                content={<PreviewImage src={encodeURI(fileUrl(background))} alt="" />}
              >
                <Button intent={Intent.PRIMARY} variant="minimal">
                  {t('Preview')}
                </Button>
              </Tooltip>
            }
          />
        </SettingRow>
      )}

      <SettingRow
        id={settingEntryAnchor(DISPLAY_ENTRY.customCss)}
        label={t('Custom CSS')}
        description={t('custom-css-description')}
      >
        <Button variant="minimal" intent={Intent.PRIMARY} onClick={handleOpenCustomCss}>
          {t('Edit custom CSS')}
        </Button>
      </SettingRow>

      <ZoomRow />
    </Section>
  )
}

export const PanelsConfig = () => {
  const { t } = useTranslation('setting')
  const enableAvatar = useConfig('poi.appearance.avatar', true)
  const selectedAvatarType = useConfig('poi.appearance.avatarType', 'rarity')

  const handleSetAvatarType = (e: React.ChangeEvent<HTMLSelectElement>) => {
    config.set('poi.appearance.avatarType', e.target.value)
  }

  return (
    <Section title={t('Panels')}>
      <TabAreaRow />
      <SwitchRow
        id={settingEntryAnchor(DISPLAY_ENTRY.smoothTransition)}
        label={t('Enable Smooth Transition')}
        configName="poi.transition.enable"
        defaultValue
      />
      <SwitchRow
        id={settingEntryAnchor(DISPLAY_ENTRY.fleetDetail)}
        label={t('Display detailed fleet info in main panel')}
        configName="poi.appearance.enableOverviewFleetDetail"
      />
      <SwitchRow
        id={settingEntryAnchor(DISPLAY_ENTRY.avatar)}
        label={t('Show shipgirl avatar')}
        configName="poi.appearance.avatar"
        defaultValue
      />
      <SettingRow
        id={settingEntryAnchor(DISPLAY_ENTRY.avatarBackground)}
        label={t('AvatarBackground')}
        labelFor="setting-avatar-type"
        indent
      >
        <HTMLSelect
          id="setting-avatar-type"
          value={selectedAvatarType}
          onChange={handleSetAvatarType}
          disabled={!enableAvatar}
        >
          {avatarType.map(({ name, value }) => (
            <option key={value} value={value}>
              {t(name)}
            </option>
          ))}
        </HTMLSelect>
      </SettingRow>
    </Section>
  )
}

const ICON_SETS = [
  { key: 'equipmentIcons', entryId: DISPLAY_ENTRY.equipmentIcons, label: 'Equipment icons' },
  { key: 'resourceIcons', entryId: DISPLAY_ENTRY.resourceIcons, label: 'Resource icons' },
] as const

export const IconsConfig = () => {
  const { t } = useTranslation('setting')
  const equipmentIcons = useConfig('poi.appearance.equipmentIcons', 'reconstructed')
  const resourceIcons = useConfig('poi.appearance.resourceIcons', 'reconstructed')
  const values = { equipmentIcons, resourceIcons }

  return (
    <Section title={t('Icons')}>
      {ICON_SETS.map(({ key, entryId, label }) => (
        <SettingRow
          key={key}
          id={settingEntryAnchor(entryId)}
          label={t(label)}
          labelFor={`setting-${key}`}
        >
          <HTMLSelect
            id={`setting-${key}`}
            value={values[key]}
            onChange={(e) => {
              const next = e.currentTarget.value
              if (isIconSet(next)) config.set(`poi.appearance.${key}`, next)
            }}
          >
            <option value="reconstructed">{t('HD game-style icons')}</option>
            <option value="game">{t('Original game icons')}</option>
            <option value="classic">{t('Simplified icons')}</option>
          </HTMLSelect>
        </SettingRow>
      ))}
    </Section>
  )
}
