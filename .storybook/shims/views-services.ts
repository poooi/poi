const noop = (): undefined => undefined
const asyncNoop = async (): Promise<undefined> => undefined

const pluginManager = {
  init: asyncNoop,
  install: asyncNoop,
  uninstall: asyncNoop,
  update: asyncNoop,
  getPluginList: () => [],
  getPluginMeta: () => undefined,
  loadPlugin: asyncNoop,
}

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
  download: asyncNoop,
  install: noop,
}

export const utils = {
  isNumeric: (value: unknown) => typeof value === 'number' && Number.isFinite(value),
}

export { pluginManager }
export default pluginManager
