import type { Config } from 'lib/config'
import type { IconSet } from 'lib/icon-set'

import type { SettingsEntry, SettingsTabSchema } from '../schema-types'

export const DISPLAY_TAB_ID = 1
export const DISPLAY_TAB_TITLE = 'Display'

export const DISPLAY_ENTRY = {
  gamePosition: 'display.game-position',
  windowMode: 'display.window-mode',
  theme: 'display.theme',
  background: 'display.background',
  customBackground: 'display.custom-background',
  customCss: 'display.custom-css',
  zoom: 'display.zoom',
  tabArea: 'display.tab-area',
  smoothTransition: 'display.smooth-transition',
  fleetDetail: 'display.fleet-detail',
  avatar: 'display.avatar',
  avatarBackground: 'display.avatar-background',
  controlBar: 'display.control-bar',
  equipmentIcons: 'display.equipment-icons',
  resourceIcons: 'display.resource-icons',
  fixedResolution: 'display.fixed-resolution',
  resolutionWidth: 'display.resolution-width',
} as const

export const CONTROL_BAR_ANCHOR = 'settings-control-bar'

export const supportsVibrancy = (platform: NodeJS.Platform = process.platform): boolean =>
  platform === 'darwin' || platform === 'win32'

export type GamePosition = 'left' | 'top' | 'bottom' | 'right'
export type WindowMode = 'docked' | 'separate' | 'overlay'
export type TabLayout = 'single' | 'side-by-side' | 'stacked'

export const GAME_POSITION_OPTIONS: Record<GamePosition, string> = {
  left: 'Game on the left',
  top: 'Game on top',
  bottom: 'Game at the bottom',
  right: 'Game on the right',
}

export const WINDOW_MODE_OPTIONS: Record<WindowMode, string> = {
  docked: 'Docked',
  separate: 'Separate window',
  overlay: 'Overlay panel',
}

export const TAB_LAYOUT_OPTIONS: Record<TabLayout, string> = {
  single: 'Single',
  'side-by-side': 'Side by side',
  stacked: 'Stacked',
}

export const AVATAR_BACKGROUND_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: 'none', label: 'setting:none' },
  { value: 'shiptype', label: 'setting:Type' },
  { value: 'range', label: 'data:Range' },
  { value: 'tag', label: 'main:Ship tag' },
  { value: 'speed', label: 'data:Speed' },
  { value: 'rarity', label: 'setting:Rarity' },
]

export const ICON_SET_OPTIONS: ReadonlyArray<{ value: IconSet; label: string }> = [
  { value: 'reconstructed', label: 'HD game-style icons' },
  { value: 'game', label: 'Original game icons' },
  { value: 'classic', label: 'Simplified icons' },
]

export const getBackgroundOptions = (
  platform: NodeJS.Platform = process.platform,
): ReadonlyArray<{ value: number; label: string }> =>
  supportsVibrancy(platform)
    ? [
        { value: 0, label: 'Default' },
        { value: 1, label: 'Vibrance' },
        { value: 2, label: 'Custom background' },
      ]
    : [
        { value: 0, label: 'Default' },
        { value: 2, label: 'Custom background' },
      ]

const toOptionRecord = (
  options: ReadonlyArray<{ value: string | number; label: string }>,
): Record<string, string> =>
  Object.fromEntries(options.map((opt) => [String(opt.value), opt.label]))

export const isResolutionFixed = (c: Config): boolean => {
  const isolate = Boolean(c.poi?.layout?.isolate)
  const value = isolate
    ? c.poi?.webview?.windowUseFixedResolution
    : c.poi?.webview?.useFixedResolution
  return value ?? true
}

export const createDisplaySchema = (
  platform: NodeJS.Platform = process.platform,
): SettingsTabSchema => {
  const backgroundOptions = toOptionRecord(getBackgroundOptions(platform))
  const avatarBackgroundOptions = toOptionRecord(AVATAR_BACKGROUND_OPTIONS)
  const iconOptions = toOptionRecord(ICON_SET_OPTIONS)

  return {
    id: DISPLAY_TAB_ID,
    title: DISPLAY_TAB_TITLE,
    sections: [
      {
        id: 'display.layout',
        title: 'Layout',
        entries: [
          {
            id: DISPLAY_ENTRY.gamePosition,
            label: 'Game position',
            options: GAME_POSITION_OPTIONS,
          } satisfies SettingsEntry,
          {
            id: DISPLAY_ENTRY.windowMode,
            label: 'Window mode',
            description: 'Game page will be refreshed when switching to or from a separate window',
            options: WINDOW_MODE_OPTIONS,
          } satisfies SettingsEntry,
        ],
      },
      {
        id: 'display.appearance',
        title: 'Appearance',
        entries: [
          {
            id: DISPLAY_ENTRY.theme,
            label: 'Themes',
            options: {
              light: 'Light',
              dark: 'Dark',
            },
          } satisfies SettingsEntry,
          {
            id: DISPLAY_ENTRY.background,
            label: 'Background',
            options: backgroundOptions,
          } satisfies SettingsEntry,
          {
            id: DISPLAY_ENTRY.customBackground,
            label: 'Custom background',
            blockedBy: (c) =>
              c.poi?.appearance?.vibrant === 2 ? undefined : DISPLAY_ENTRY.background,
          } satisfies SettingsEntry,
          {
            id: DISPLAY_ENTRY.customCss,
            label: 'Custom CSS',
            description: 'custom-css-description',
            aliases: ['Edit custom CSS'],
          } satisfies SettingsEntry,
          {
            id: DISPLAY_ENTRY.zoom,
            label: 'Zoom',
          } satisfies SettingsEntry,
        ],
      },
      {
        id: 'display.panels',
        title: 'Panels',
        entries: [
          {
            id: DISPLAY_ENTRY.tabArea,
            label: 'Tab area',
            options: TAB_LAYOUT_OPTIONS,
          } satisfies SettingsEntry,
          {
            id: DISPLAY_ENTRY.smoothTransition,
            label: 'Enable Smooth Transition',
          } satisfies SettingsEntry,
          {
            id: DISPLAY_ENTRY.fleetDetail,
            label: 'Display detailed fleet info in main panel',
          } satisfies SettingsEntry,
          {
            id: DISPLAY_ENTRY.avatar,
            label: 'Show shipgirl avatar',
          } satisfies SettingsEntry,
          {
            id: DISPLAY_ENTRY.avatarBackground,
            label: 'AvatarBackground',
            options: avatarBackgroundOptions,
            blockedBy: (c) =>
              (c.poi?.appearance?.avatar ?? true) ? undefined : DISPLAY_ENTRY.avatar,
          } satisfies SettingsEntry,
        ],
      },
      {
        id: 'display.control-bar',
        title: 'Control bar',
        entries: [
          {
            id: DISPLAY_ENTRY.controlBar,
            anchor: CONTROL_BAR_ANCHOR,
            label: 'Control bar',
            description: 'control-bar-drag-hint',
          } satisfies SettingsEntry,
        ],
      },
      {
        id: 'display.icons',
        title: 'Icons',
        entries: [
          {
            id: DISPLAY_ENTRY.equipmentIcons,
            label: 'Equipment icons',
            options: iconOptions,
          } satisfies SettingsEntry,
          {
            id: DISPLAY_ENTRY.resourceIcons,
            label: 'Resource icons',
            options: iconOptions,
          } satisfies SettingsEntry,
        ],
      },
      {
        id: 'display.resolution',
        title: 'Game resolution',
        entries: [
          {
            id: DISPLAY_ENTRY.fixedResolution,
            label: 'Use fixed resolution for game area',
          } satisfies SettingsEntry,
          {
            id: DISPLAY_ENTRY.resolutionWidth,
            label: 'Game resolution',
            aliases: ['width', 'px'],
            blockedBy: (c) => (isResolutionFixed(c) ? undefined : DISPLAY_ENTRY.fixedResolution),
          } satisfies SettingsEntry,
        ],
      },
    ],
  }
}
