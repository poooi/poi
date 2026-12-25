import { LOCALES } from 'views/utils/locale'

import type { SettingsEntry, SettingsTabSchema } from '../schema-types'

export const GENERAL_TAB_ID = 0
export const GENERAL_TAB_TITLE = 'General'

export const GENERAL_ENTRY = {
  homepage: 'general.homepage',
  language: 'general.language',
  colorblindFilter: 'general.colorblind-filter',
  bossKey: 'general.boss-key',
  searchShortcut: 'general.search-shortcut',
  confirmQuit: 'general.confirm-quit',
  screenshotFormat: 'general.screenshot-format',
  screenshotPath: 'general.screenshot-path',
  screenshotCanvas: 'general.screenshot-canvas',
} as const

export const COLORBLIND_FILTERS = [
  'none',
  'protanopia',
  'protanomaly',
  'deuteranopia',
  'deuteranomaly',
  'tritanopia',
  'tritanomaly',
  'achromatopsia',
  'achromatomaly',
] as const

export const normalizeColorblindFilter = (value?: string): string =>
  !value || value === 'null' ? 'none' : value

const LANGUAGE_OPTIONS: Readonly<Record<string, string>> = Object.fromEntries(
  LOCALES.map(({ locale, lng }) => [locale, lng]),
)

const COLORBLIND_OPTIONS: Readonly<Record<string, string>> = Object.fromEntries(
  COLORBLIND_FILTERS.map((mode) => [mode, `setting:${mode}`]),
)

export const createGeneralSchema = (
  platform: NodeJS.Platform = process.platform,
): SettingsTabSchema => {
  const isMacOS = platform === 'darwin'

  return {
    id: GENERAL_TAB_ID,
    title: GENERAL_TAB_TITLE,
    sections: [
      {
        id: 'general.browser',
        title: 'Browser',
        entries: [
          {
            id: GENERAL_ENTRY.homepage,
            label: 'Browser',
            aliases: ['Set as homepage', 'Load homepage', 'Input address'],
          } satisfies SettingsEntry,
        ],
      },
      {
        id: 'general.language',
        title: 'Language & accessibility',
        entries: [
          {
            id: GENERAL_ENTRY.language,
            label: 'Language',
            options: LANGUAGE_OPTIONS,
          } satisfies SettingsEntry,
          {
            id: GENERAL_ENTRY.colorblindFilter,
            label: 'Color blind mode',
            description: 'colorblind-filter-description',
            options: COLORBLIND_OPTIONS,
          } satisfies SettingsEntry,
        ],
      },
      {
        id: 'general.keyboard',
        title: 'Keyboard & window',
        entries: [
          {
            id: GENERAL_ENTRY.bossKey,
            label: 'Boss key',
          } satisfies SettingsEntry,
          {
            id: GENERAL_ENTRY.searchShortcut,
            label: 'Search ships and equipment',
          } satisfies SettingsEntry,
          {
            id: GENERAL_ENTRY.confirmQuit,
            label: 'Confirm before exit',
            ...(isMacOS
              ? {
                  description: 'Set this in the OS X App Menu',
                }
              : {}),
          } satisfies SettingsEntry,
        ],
      },
      {
        id: 'general.screenshot',
        title: 'Screenshot',
        entries: [
          {
            id: GENERAL_ENTRY.screenshotFormat,
            label: 'Format',
            options: {
              png: 'PNG',
              jpg: 'JPEG',
            },
          } satisfies SettingsEntry,
          {
            id: GENERAL_ENTRY.screenshotPath,
            label: 'Save to',
            aliases: ['Screenshot Folder'],
          } satisfies SettingsEntry,
          {
            id: GENERAL_ENTRY.screenshotCanvas,
            label: 'Capture screenshot using canvas directly',
          } satisfies SettingsEntry,
        ],
      },
    ],
  }
}
