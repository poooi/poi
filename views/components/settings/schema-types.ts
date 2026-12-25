import type { Config, ConfigStringPath } from 'lib/config'

export type ScalarConfigPath = Exclude<ConfigStringPath, ''>

export interface SettingsEntry {
  readonly id: string
  readonly label: string
  readonly qualifier?: string
  readonly description?: string
  readonly options?: Readonly<Record<string, string>>
  readonly aliases?: readonly string[]
  readonly blockedBy?: (current: Config) => string | undefined
  readonly compare?: ScalarConfigPath | ((current: Config, defaults: Config) => boolean)
  readonly anchor?: string
  readonly openPanel?: 'plugin-options'
}

export interface SettingsSectionSchema {
  readonly id: string
  readonly title: string
  readonly entries: readonly SettingsEntry[]
}

export interface SettingsTabSchema {
  readonly id: number
  readonly title: string
  readonly sections: readonly SettingsSectionSchema[]
}

export const settingEntryAnchor = (entryId: string, customAnchor?: string): string =>
  customAnchor ?? `setting-entry-${entryId}`
