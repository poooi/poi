import type { SettingsEntry, SettingsTabSchema } from '../schema-types'

export const PLUGINS_TAB_ID = 3
export const PLUGINS_TAB_TITLE = 'Plugins'

export const PLUGIN_ENTRY = {
  autoswitch: 'plugins.autoswitch',
  autoswitchMain: 'plugins.autoswitch-main',
  autoUpdate: 'plugins.auto-update',
  beta: 'plugins.beta',
  npmMirror: 'plugins.npm-mirror',
} as const

export const defaultPackageMirror = (language: string): string =>
  language === 'zh-CN' ? 'taobao' : 'npm'

export const createPluginsSchema = (): SettingsTabSchema => ({
  id: PLUGINS_TAB_ID,
  title: PLUGINS_TAB_TITLE,
  sections: [
    {
      id: 'plugins.options',
      title: 'Plugin options',
      entries: [
        {
          id: PLUGIN_ENTRY.autoswitch,
          openPanel: 'plugin-options',
          label: 'Switch to Plugin Automatically',
          compare: 'poi.autoswitch.enabled',
        } satisfies SettingsEntry,
        {
          id: PLUGIN_ENTRY.autoswitchMain,
          openPanel: 'plugin-options',
          label: 'Enable autoswitch for main panel',
          blockedBy: (c) =>
            (c.poi?.autoswitch?.enabled ?? true) ? undefined : PLUGIN_ENTRY.autoswitch,
          compare: 'poi.autoswitch.main',
        } satisfies SettingsEntry,
        {
          id: PLUGIN_ENTRY.autoUpdate,
          openPanel: 'plugin-options',
          label: 'Update plugins at startup',
          compare: 'packageManager.enableAutoUpdate',
        } satisfies SettingsEntry,
        {
          id: PLUGIN_ENTRY.beta,
          openPanel: 'plugin-options',
          label: 'Try plugin beta version',
          compare: 'packageManager.enableBetaPluginCheck',
        } satisfies SettingsEntry,
        {
          id: PLUGIN_ENTRY.npmMirror,
          openPanel: 'plugin-options',
          label: 'npm server',
          options: {
            taobao: 'Taobao (CN)',
            cnpm: 'cnpm (CN)',
            npm: 'npmjs (US)',
          },
          compare: (current, defaults) => {
            const defMirror = defaults.packageManager?.mirrorName ?? 'npm'
            const curMirror = current.packageManager?.mirrorName ?? defMirror
            return curMirror !== defMirror
          },
        } satisfies SettingsEntry,
      ],
    },
  ],
})
