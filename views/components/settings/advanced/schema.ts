import type { SettingsEntry, SettingsTabSchema } from '../schema-types'

export const ADVANCED_TAB_ID = 5
export const ADVANCED_TAB_TITLE = 'Advanced'

export const ADVANCED_ENTRY = {
  currentCacheSize: 'advanced.current-cache-size',
  maxCacheSize: 'advanced.max-cache-size',
  thirdPartyCache: 'advanced.third-party-cache',
  clearStorage: 'advanced.clear-storage',
  disableHwaccel: 'advanced.disable-hwaccel',
  safeMode: 'advanced.safe-mode',
  networkLog: 'advanced.network-log',
  startupShortcut: 'advanced.startup-shortcut',
  dmmCookie: 'advanced.dmm-cookie',
  bypassGoogle: 'advanced.bypass-google',
  disableNetworkAlert: 'advanced.disable-network-alert',
  analytics: 'advanced.analytics',
  exceptionReporting: 'advanced.exception-reporting',
  mcpEnabled: 'advanced.mcp-enabled',
  mcpPort: 'advanced.mcp-port',
  mcpToken: 'advanced.mcp-token',
  mcpClientConfig: 'advanced.mcp-client-config',
  mcpAllowScreenshot: 'advanced.mcp-allow-screenshot',
  mcpAllowNavigation: 'advanced.mcp-allow-navigation',
  mcpAllowConfig: 'advanced.mcp-allow-config',
  mcpAllowAppControl: 'advanced.mcp-allow-app-control',
  mcpAllowNotifications: 'advanced.mcp-allow-notifications',
  mcpAllowPluginData: 'advanced.mcp-allow-plugin-data',
} as const

export const createAdvancedSchema = (
  platform: NodeJS.Platform = process.platform,
): SettingsTabSchema => ({
  id: ADVANCED_TAB_ID,
  title: ADVANCED_TAB_TITLE,
  sections: [
    {
      id: 'advanced.storage',
      title: 'Storage',
      entries: [
        {
          id: ADVANCED_ENTRY.currentCacheSize,
          label: 'Current cache size',
        } satisfies SettingsEntry,
        {
          id: ADVANCED_ENTRY.maxCacheSize,
          label: 'Maximum cache size',
        } satisfies SettingsEntry,
        {
          id: ADVANCED_ENTRY.thirdPartyCache,
          label: '3rd party cache',
        } satisfies SettingsEntry,
        {
          id: ADVANCED_ENTRY.clearStorage,
          label: 'Clear',
          description: 'If connection error occurs frequently, delete both of them',
          aliases: ['Delete cookies', 'Delete cache', 'Revoke trusted / ignored certificates'],
        } satisfies SettingsEntry,
      ],
    },
    {
      id: 'advanced.system',
      title: 'System',
      entries: [
        {
          id: ADVANCED_ENTRY.disableHwaccel,
          label: 'Disable Hardware Acceleration',
        } satisfies SettingsEntry,
        {
          id: ADVANCED_ENTRY.safeMode,
          label: 'Enter safe mode on next startup',
        } satisfies SettingsEntry,
        {
          id: ADVANCED_ENTRY.networkLog,
          label: 'Show network status in notification bar',
        } satisfies SettingsEntry,
        ...(platform === 'win32'
          ? [
              {
                id: ADVANCED_ENTRY.startupShortcut,
                label: 'Create shortcut on startup',
                description: 'Notification may not be working without shortcut',
              } satisfies SettingsEntry,
            ]
          : []),
      ],
    },
    {
      id: 'advanced.workarounds',
      title: 'Game access workarounds',
      entries: [
        {
          id: ADVANCED_ENTRY.dmmCookie,
          label: 'Editing DMM Cookie Region Flag',
          description: 'workaround-description',
        } satisfies SettingsEntry,
        {
          id: ADVANCED_ENTRY.bypassGoogle,
          label: 'Bypass Google login restriction',
        } satisfies SettingsEntry,
        {
          id: ADVANCED_ENTRY.disableNetworkAlert,
          label: 'Prevent DMM Network Change Popup',
        } satisfies SettingsEntry,
      ],
    },
    {
      id: 'advanced.privacy',
      title: 'Privacy',
      entries: [
        {
          id: ADVANCED_ENTRY.analytics,
          label: 'Send data to Google Analytics',
        } satisfies SettingsEntry,
        {
          id: ADVANCED_ENTRY.exceptionReporting,
          label: 'Send program exceptions to poi team',
        } satisfies SettingsEntry,
      ],
    },
    {
      id: 'advanced.mcp',
      title: 'MCP server',
      entries: [
        {
          id: ADVANCED_ENTRY.mcpEnabled,
          label: 'Enable MCP server',
          description: 'mcp-server-description',
          aliases: ['MCP'],
        } satisfies SettingsEntry,
        {
          id: ADVANCED_ENTRY.mcpPort,
          label: 'Port',
          aliases: ['MCP'],
          blockedBy: (c) => (c.poi?.mcp?.enabled ? undefined : ADVANCED_ENTRY.mcpEnabled),
        } satisfies SettingsEntry,
        {
          id: ADVANCED_ENTRY.mcpToken,
          label: 'Access token',
          description: 'mcp-token-description',
          aliases: ['MCP', 'Regenerate token'],
          blockedBy: (c) => (c.poi?.mcp?.enabled ? undefined : ADVANCED_ENTRY.mcpEnabled),
        } satisfies SettingsEntry,
        {
          id: ADVANCED_ENTRY.mcpClientConfig,
          label: 'Client configuration',
          description: 'mcp-client-config-description',
          aliases: ['MCP'],
          blockedBy: (c) => (c.poi?.mcp?.enabled ? undefined : ADVANCED_ENTRY.mcpEnabled),
        } satisfies SettingsEntry,
        {
          id: ADVANCED_ENTRY.mcpAllowScreenshot,
          label: 'Allow screenshots',
          aliases: ['MCP'],
        } satisfies SettingsEntry,
        {
          id: ADVANCED_ENTRY.mcpAllowNavigation,
          label: 'Allow switching tabs and panels',
          aliases: ['MCP'],
        } satisfies SettingsEntry,
        {
          id: ADVANCED_ENTRY.mcpAllowConfig,
          label: 'Allow reading and changing settings',
          aliases: ['MCP'],
        } satisfies SettingsEntry,
        {
          id: ADVANCED_ENTRY.mcpAllowAppControl,
          label: 'Allow app control',
          description: 'mcp-allow-app-control-description',
          aliases: ['MCP'],
        } satisfies SettingsEntry,
        {
          id: ADVANCED_ENTRY.mcpAllowNotifications,
          label: 'Forward notifications',
          aliases: ['MCP'],
        } satisfies SettingsEntry,
        {
          id: ADVANCED_ENTRY.mcpAllowPluginData,
          label: 'Allow reading plugin data',
          description: 'mcp-allow-plugin-data-description',
          aliases: ['MCP'],
        } satisfies SettingsEntry,
      ],
    },
  ],
})
