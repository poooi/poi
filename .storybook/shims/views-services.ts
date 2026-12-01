const noop = (): undefined => undefined
const asyncNoop = async (): Promise<undefined> => undefined

type StoryPluginStatus = {
  enabled?: boolean
  isBroken?: boolean
  isRead?: boolean
  needRollback?: boolean
}

const VALID = 0
const DISABLED = 1
const NEEDUPDATE = 2
const BROKEN = 3

const pluginManager = {
  BROKEN,
  DISABLED,
  NEEDUPDATE,
  VALID,
  getStatusOfPlugin: (plugin: StoryPluginStatus): number => {
    if (plugin.isBroken || plugin.needRollback) return BROKEN
    if (plugin.isRead === false) return DISABLED
    if (!plugin.enabled) return DISABLED
    return VALID
  },
  getPluginList: () => [],
  getPluginMeta: () => undefined,
  init: asyncNoop,
  install: asyncNoop,
  loadPlugin: asyncNoop,
  uninstall: asyncNoop,
  update: asyncNoop,
}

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

export { pluginManager }
export default pluginManager
