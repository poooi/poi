import type { Plugin, PluginOperation } from 'views/services/plugin-manager/utils'

import { createAction } from '@reduxjs/toolkit'

export const createPluginInitializeAction = createAction<Plugin[]>('@@Plugin/initialize')

export const createPluginAddAction = createAction<Plugin>('@@Plugin/add')

/** Start (`operation`) or finish (`null`) a package operation on an installed plugin. */
export const createPluginOperationAction = createAction<{
  packageName: string
  operation: PluginOperation | null
}>('@@Plugin/operation')

/** A newer compatible version was found on the registry. */
export const createPluginUpdateAvailableAction = createAction<{
  packageName: string
  latestVersion: string
}>('@@Plugin/updateAvailable')

export const createPluginRemoveAction = createAction<Plugin>('@@Plugin/remove')
