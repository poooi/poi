import FontAwesome from '@skagami/react-fontawesome'
import React from 'react'

import type { Plugin } from './types'

const hasOwn = (plugin: object, key: string): boolean => Object.hasOwn(plugin, key)

/**
 * The plugin's icon, built from its `icon` field. React elements are not kept
 * in Redux; an object that carries its own `displayIcon` (a bundled plugin
 * card that is not installed) keeps it.
 */
export function getPluginDisplayIcon(
  plugin: Partial<Pick<Plugin, 'icon' | 'displayIcon'>>,
): React.JSX.Element | null {
  if (hasOwn(plugin, 'displayIcon')) return plugin.displayIcon ?? null
  const { icon } = plugin
  if (icon == null) return null
  if (Array.isArray(icon)) return <FontAwesome icon={icon} />
  return <FontAwesome name={icon.split('/')[1] || icon || 'th-large'} />
}

/** The plugin's icon followed by its name, for menus and settings cards. */
export function getPluginDisplayName(
  plugin: Partial<Pick<Plugin, 'icon' | 'name' | 'displayIcon' | 'displayName'>>,
): React.ReactNode {
  if (hasOwn(plugin, 'displayName')) return plugin.displayName
  return (
    <>
      {getPluginDisplayIcon(plugin)} {plugin.name}
    </>
  )
}

/** The plugin's name as plain text, for filtering and labels. */
export function getPluginDisplayText(
  plugin: Partial<Pick<Plugin, 'name' | 'displayName'>>,
): string {
  if (hasOwn(plugin, 'displayName') && typeof plugin.displayName === 'string') {
    return plugin.displayName
  }
  return plugin.name ?? ''
}
