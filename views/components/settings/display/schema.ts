import type { Config } from 'lib/config'
import type { IconSet } from 'lib/icon-set'

import { type ControlLayout, normalizeControlLayout } from 'views/components/info/control-layout'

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

export const isDocked = (c: Config): boolean => !c.poi?.layout?.overlay && !c.poi?.layout?.isolate

export const windowMode = (c: Config): WindowMode => {
  if (c.poi?.layout?.isolate) return 'separate'
  if (c.poi?.layout?.overlay) return 'overlay'
  return 'docked'
}

export const gamePosition = (c: Config): GamePosition => {
  const mode = c.poi?.layout?.mode ?? 'horizontal'
  const reverse = Boolean(c.poi?.layout?.reverse)
  if (mode === 'vertical') return reverse ? 'bottom' : 'top'
  return reverse ? 'right' : 'left'
}

export const tabLayout = (c: Config): TabLayout => {
  if (!c.poi?.tabarea?.double) return 'single'
  return c.poi?.tabarea?.vertical ? 'stacked' : 'side-by-side'
}

export const isResolutionFixed = (c: Config): boolean => {
  const isolate = Boolean(c.poi?.layout?.isolate)
  const value = isolate
    ? c.poi?.webview?.windowUseFixedResolution
    : c.poi?.webview?.useFixedResolution
  return value ?? true
}

export const resolutionWidth = (c: Config): number => {
  const isolate = Boolean(c.poi?.layout?.isolate)
  const value = isolate ? c.poi?.webview?.windowWidth : c.poi?.webview?.width
  return typeof value === 'number' && Number.isFinite(value) ? value : 1200
}

export const areControlLayoutsEqual = (a: ControlLayout, b: ControlLayout): boolean => {
  if (a.order.length !== b.order.length) return false
  if (a.hidden.length !== b.hidden.length) return false
  for (let i = 0; i < a.order.length; i++) {
    if (a.order[i] !== b.order[i]) return false
  }
  for (let i = 0; i < a.hidden.length; i++) {
    if (a.hidden[i] !== b.hidden[i]) return false
  }
  const aKeys = Object.keys(a.alternate)
  const bKeys = Object.keys(b.alternate)
  if (aKeys.length !== bKeys.length) return false
  for (const [key, value] of Object.entries(a.alternate)) {
    if (Reflect.get(b.alternate, key) !== value) return false
  }
  return true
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
            compare: (current, defaults) =>
              isDocked(current) && gamePosition(current) !== gamePosition(defaults),
          } satisfies SettingsEntry,
          {
            id: DISPLAY_ENTRY.windowMode,
            label: 'Window mode',
            description: 'Game page will be refreshed when switching to or from a separate window',
            options: WINDOW_MODE_OPTIONS,
            compare: (current, defaults) => windowMode(current) !== windowMode(defaults),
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
            compare: 'poi.appearance.theme',
          } satisfies SettingsEntry,
          {
            id: DISPLAY_ENTRY.background,
            label: 'Background',
            options: backgroundOptions,
            compare: 'poi.appearance.vibrant',
          } satisfies SettingsEntry,
          {
            id: DISPLAY_ENTRY.customBackground,
            label: 'Custom background',
            blockedBy: (c) =>
              c.poi?.appearance?.vibrant === 2 ? undefined : DISPLAY_ENTRY.background,
            compare: (current, defaults) =>
              (current.poi?.appearance?.background ?? '') !==
              (defaults.poi?.appearance?.background ?? ''),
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
            compare: 'poi.appearance.zoom',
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
            compare: (current, defaults) => tabLayout(current) !== tabLayout(defaults),
          } satisfies SettingsEntry,
          {
            id: DISPLAY_ENTRY.smoothTransition,
            label: 'Enable Smooth Transition',
            compare: 'poi.transition.enable',
          } satisfies SettingsEntry,
          {
            id: DISPLAY_ENTRY.fleetDetail,
            label: 'Display detailed fleet info in main panel',
            compare: (current, defaults) =>
              Boolean(current.poi?.appearance?.enableOverviewFleetDetail) !==
              Boolean(defaults.poi?.appearance?.enableOverviewFleetDetail),
          } satisfies SettingsEntry,
          {
            id: DISPLAY_ENTRY.avatar,
            label: 'Show shipgirl avatar',
            compare: 'poi.appearance.avatar',
          } satisfies SettingsEntry,
          {
            id: DISPLAY_ENTRY.avatarBackground,
            label: 'AvatarBackground',
            options: avatarBackgroundOptions,
            blockedBy: (c) =>
              (c.poi?.appearance?.avatar ?? true) ? undefined : DISPLAY_ENTRY.avatar,
            compare: 'poi.appearance.avatarType',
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
            compare: (current, defaults) =>
              !areControlLayoutsEqual(
                normalizeControlLayout(current.poi?.control),
                normalizeControlLayout(defaults.poi?.control),
              ),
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
            compare: 'poi.appearance.equipmentIcons',
          } satisfies SettingsEntry,
          {
            id: DISPLAY_ENTRY.resourceIcons,
            label: 'Resource icons',
            options: iconOptions,
            compare: 'poi.appearance.resourceIcons',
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
            compare: (current, defaults) => {
              const isolate = Boolean(current.poi?.layout?.isolate)
              const curVal =
                (isolate
                  ? current.poi?.webview?.windowUseFixedResolution
                  : current.poi?.webview?.useFixedResolution) ?? true
              const defVal =
                (isolate
                  ? defaults.poi?.webview?.windowUseFixedResolution
                  : defaults.poi?.webview?.useFixedResolution) ?? true
              return curVal !== defVal
            },
          } satisfies SettingsEntry,
          {
            id: DISPLAY_ENTRY.resolutionWidth,
            label: 'Game resolution',
            aliases: ['width', 'px'],
            blockedBy: (c) => (isResolutionFixed(c) ? undefined : DISPLAY_ENTRY.fixedResolution),
            compare: (current, defaults) => {
              const isolate = Boolean(current.poi?.layout?.isolate)
              const curRaw = isolate
                ? current.poi?.webview?.windowWidth
                : current.poi?.webview?.width
              const defRaw = isolate
                ? defaults.poi?.webview?.windowWidth
                : defaults.poi?.webview?.width
              const curVal = typeof curRaw === 'number' && Number.isFinite(curRaw) ? curRaw : 1200
              const defVal = typeof defRaw === 'number' && Number.isFinite(defRaw) ? defRaw : 1200
              return curVal !== defVal
            },
          } satisfies SettingsEntry,
        ],
      },
    ],
  }
}
