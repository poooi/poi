import type React from 'react'

import { accessSync } from 'fs-extra'
import { each } from 'lodash'
import { join } from 'path'
import i18next, {
  addGlobalI18n,
  addResourceBundleDebounce,
  registerLanguageResourceLoader,
} from 'views/env-parts/i18next'
import { readI18nResources } from 'views/utils/tools'

import type { Plugin } from './types'

// Plugin directories are remembered so a later language switch can load the
// same namespaces without re-running discovery for every plugin.
const pluginI18nDirectories = new Map<string, string>()

const loadPluginI18n = (namespace: string, i18nFilePath: string, language: string) => {
  // GlobalSearch asks for `resources:en-US` even while another language is
  // active, so the translator's name table keeps both bundles.
  const locales =
    namespace === 'resources' && language !== 'en-US' ? [language, 'en-US'] : [language]
  each(locales, (locale) => {
    addResourceBundleDebounce(
      locale,
      namespace,
      readI18nResources(join(i18nFilePath, `${locale}.json`)),
      true,
      true,
    )
  })
}

registerLanguageResourceLoader((language) => {
  each([...pluginI18nDirectories], ([namespace, i18nFilePath]) => {
    loadPluginI18n(namespace, i18nFilePath, language)
  })
})

export function updateI18n(plugin: Plugin): Plugin {
  let i18nFile: string | null = null
  if (plugin.i18nDir != null) {
    i18nFile = join(plugin.pluginPath, plugin.i18nDir)
  } else {
    try {
      accessSync(join(plugin.pluginPath, 'i18n'))
      i18nFile = join(plugin.pluginPath, 'i18n')
    } catch (_) {
      try {
        accessSync(join(plugin.pluginPath, 'assets', 'i18n'))
        i18nFile = join(plugin.pluginPath, 'assets', 'i18n')
      } catch (_error) {
        console.warn(`${plugin.packageName}: No translate file found.`)
      }
    }
  }
  if (i18nFile != null) {
    const namespace = plugin.id
    const i18nFilePath = i18nFile
    pluginI18nDirectories.set(namespace, i18nFilePath)
    addGlobalI18n(namespace)
    loadPluginI18n(namespace, i18nFilePath, i18next.resolvedLanguage ?? i18next.language ?? 'en-US')
    return {
      ...plugin,
      name: i18next.t(`${namespace}:${plugin.name}`),
      description:
        typeof plugin.description === 'string'
          ? (i18next.t(`${namespace}:${plugin.description}`) satisfies string)
          : (plugin.description satisfies React.ReactNode),
    }
  }
  return plugin
}
