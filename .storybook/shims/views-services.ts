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
