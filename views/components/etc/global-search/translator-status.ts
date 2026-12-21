import type { Plugin } from 'views/services/plugin-manager/types'

export const TRANSLATOR_PACKAGE = 'poi-plugin-translator'

/**
 * Whether poi-plugin-translator's names are available to search. Being
 * installed is enough: the plugin manager loads an installed plugin's i18n
 * files whether or not it is enabled, broken or incompatible, so only a
 * missing plugin leaves the names out.
 */
export const isTranslatorInstalled = (
  plugins: readonly Pick<Plugin, 'packageName' | 'state'>[] | undefined,
): boolean => {
  const plugin = plugins?.find((p) => p.packageName === TRANSLATOR_PACKAGE)
  return plugin != null && plugin.state !== 'not-installed'
}
