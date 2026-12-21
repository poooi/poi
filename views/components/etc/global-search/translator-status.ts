import type { Plugin } from 'views/services/plugin-manager/types'

export const TRANSLATOR_PACKAGE = 'poi-plugin-translator'

/**
 * What the user would have to do for translated names to be searchable:
 * install the translator, turn it back on, or nothing. A plugin that is
 * loading, broken or incompatible gets no hint; the plugins page already says
 * what is wrong with it, and this hint could not fix it.
 */
export type TranslatorStatus = 'install' | 'enable' | 'ready'

export const translatorStatus = (
  plugins: readonly Pick<Plugin, 'packageName' | 'state' | 'enabled'>[] | undefined,
): TranslatorStatus => {
  const plugin = plugins?.find((p) => p.packageName === TRANSLATOR_PACKAGE)
  if (!plugin || plugin.state === 'not-installed') return 'install'
  // A failed load is stored disabled, so the state has to rule first: the
  // plugins page locks the switch of a broken or incompatible plugin.
  if (plugin.state === 'broken' || plugin.state === 'incompatible') return 'ready'
  if (!plugin.enabled) return 'enable'
  return 'ready'
}
