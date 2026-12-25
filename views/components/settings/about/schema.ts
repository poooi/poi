import type { SettingsEntry, SettingsTabSchema } from '../schema-types'

export const ABOUT_TAB_ID = -1
export const ABOUT_TAB_TITLE = 'About'

export const ABOUT_ENTRY = {
  checkUpdate: 'about.check-update',
  betaUpdate: 'about.beta-update',
  fcd: 'about.fcd',
  wctfDb: 'about.wctf-db',
  gpuStatus: 'about.gpu-status',
  performanceMonitor: 'about.performance-monitor',
} as const

export const createAboutSchema = (): SettingsTabSchema => ({
  id: ABOUT_TAB_ID,
  title: ABOUT_TAB_TITLE,
  sections: [
    {
      id: 'about.update',
      title: 'Update',
      entries: [
        {
          id: ABOUT_ENTRY.checkUpdate,
          label: 'Check Update',
        } satisfies SettingsEntry,
        {
          id: ABOUT_ENTRY.betaUpdate,
          label: 'Check update of beta version',
          compare: 'poi.update.beta',
        } satisfies SettingsEntry,
        {
          id: ABOUT_ENTRY.fcd,
          label: 'poi internal data',
          aliases: ['FCD'],
        } satisfies SettingsEntry,
        {
          id: ABOUT_ENTRY.wctfDb,
          label: 'Who Calls The Fleet Database',
          aliases: ['WCTF'],
        } satisfies SettingsEntry,
      ],
    },
    {
      id: 'about.gpu',
      title: 'GPU',
      entries: [
        {
          id: ABOUT_ENTRY.gpuStatus,
          label: 'GPU Status',
          aliases: ['GPU'],
        } satisfies SettingsEntry,
      ],
    },
    {
      id: 'about.performance-monitor',
      title: 'Performance Monitor',
      entries: [
        {
          id: ABOUT_ENTRY.performanceMonitor,
          label: 'Performance Monitor',
        } satisfies SettingsEntry,
      ],
    },
  ],
})
