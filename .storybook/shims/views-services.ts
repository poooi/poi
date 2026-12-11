import type { BundlePluginMeta, Plugin } from 'views/services/plugin-manager/utils'

import bundledPlugins from '../../assets/data/plugin.json'
import {
  BROKEN,
  DISABLED,
  NEEDUPDATE,
  VALID,
  getStatusOfPlugin as getPluginStatus,
} from '../../views/services/plugin-manager/status'

const noop = (): undefined => undefined
const asyncNoop = async (): Promise<undefined> => undefined

// The settings plugin page registers lifecycle listeners on mount.
const managerListeners = new Map<string, Set<(...args: unknown[]) => void>>()

const addManagerListener = (event: string, listener: (...args: unknown[]) => void) => {
  const listeners = managerListeners.get(event) ?? new Set()
  listeners.add(listener)
  managerListeners.set(event, listeners)
}

const removeManagerListener = (event: string, listener: (...args: unknown[]) => void) => {
  managerListeners.get(event)?.delete(listener)
}

const pluginManager = {
  BROKEN,
  DISABLED,
  NEEDUPDATE,
  VALID,
  getStatusOfPlugin: (plugin: Plugin): number => getPluginStatus(plugin, bundledPlugins),
  getPluginList: () => [],
  getPluginMeta: () => undefined,
  getInstalledPlugins: (): Plugin[] => [],
  getUninstalledPluginSettings: () => ({}),
  getUpdateStatus: () => false,
  getOutdatedPlugins: asyncNoop,
  init: asyncNoop,
  install: asyncNoop,
  installPlugin: asyncNoop,
  uninstall: asyncNoop,
  uninstallPlugin: asyncNoop,
  enablePlugin: asyncNoop,
  disablePlugin: asyncNoop,
  reloadPlugin: asyncNoop,
  gracefulRepair: async (): Promise<{
    succeeded: string[]
    failed: Array<{ packageName: string; error: string }>
  }> => ({ succeeded: [], failed: [] }),
  loadPlugin: asyncNoop,
  on: addManagerListener,
  once: (event: string, listener: (...args: unknown[]) => void) => {
    const wrapper = (...args: unknown[]) => {
      removeManagerListener(event, wrapper)
      listener(...args)
    }
    addManagerListener(event, wrapper)
  },
  off: removeManagerListener,
  update: asyncNoop,
}

/** `settings/plugin` builds cards for bundled-but-uninstalled plugins. */
export const bundlePluginMetaToPlugin = (meta: BundlePluginMeta, packageName: string): Plugin => ({
  author: meta.author,
  description: '',
  displayIcon: null,
  displayName: packageName,
  earliestCompatibleMain: '1.0.0',
  enabled: false,
  icon: meta.icon,
  id: packageName,
  isExtra: false,
  state: 'not-installed',
  isOutdated: false,
  lastApiVer: '1.0.0',
  latestVersion: meta.version,
  link: meta.link,
  name: packageName,
  packageData: { name: packageName, version: meta.version },
  packageName,
  pluginPath: `appdata/plugins/node_modules/${packageName}`,
  priority: 0,
  timestamp: 0,
  version: meta.version,
})

export const getNpmConfig = (prefix = '') => ({
  enableBetaPluginCheck: false,
  prefix,
  registry: 'https://registry.npmjs.org/',
})

export const installPackage = asyncNoop

export const clipboard = {
  readText: () => '',
  writeText: noop,
}

// `views/services/clipboard` is aliased here as well; it writes through the
// main process, which does not exist in the browser.
export const writeClipboardText = async (_text: string): Promise<boolean> => false
export const writeClipboardImage = async (_dataURL: string): Promise<boolean> => false
export const copyText = (_text: string): void => undefined

export const update = {
  check: asyncNoop,
  checkUpdate: asyncNoop,
  download: asyncNoop,
  install: noop,
}

export const checkUpdate = asyncNoop

export const utils = {
  isNumeric: (value: unknown) => typeof value === 'number' && Number.isFinite(value),
}

// Stories load no plugin modules: their mock plugins carry the exports and
// display elements on the object itself, so these accessors read them there.

/** `views/services/plugin-manager/runtime` */
export const getPluginLauncher = (plugin: Pick<Plugin, 'handleClick'>) => plugin.handleClick

/** `views/services/plugin-manager/runtime` */
export const getPluginExports = (
  plugin: Partial<Pick<Plugin, 'reactClass' | 'settingsClass'>>,
): Pick<Plugin, 'reactClass' | 'settingsClass'> => plugin

/** `views/services/plugin-manager/display` */
export const getPluginDisplayIcon = (plugin: Partial<Pick<Plugin, 'displayIcon'>>) =>
  plugin.displayIcon ?? null

/** `views/services/plugin-manager/display` */
export const getPluginDisplayName = (plugin: Partial<Pick<Plugin, 'displayName' | 'name'>>) =>
  plugin.displayName ?? plugin.name

/** `views/services/plugin-manager/display` */
export const getPluginDisplayText = (plugin: Partial<Pick<Plugin, 'displayName' | 'name'>>) =>
  typeof plugin.displayName === 'string' ? plugin.displayName : (plugin.name ?? '')

/** `views/services/plugin-manager/status` */
export { BROKEN, DISABLED, NEEDUPDATE, VALID }

/** `views/services/plugin-manager/record`: keep mock plugins as they are. */
export const toPluginRecord = (plugin: Plugin): Plugin => plugin

export { pluginManager }
export default pluginManager
