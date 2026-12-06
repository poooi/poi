import type { Plugin } from 'views/services/plugin-manager/utils'

import { createSlice, current } from '@reduxjs/toolkit'
import { sortBy } from 'lodash'
import { toPluginRecord } from 'views/services/plugin-manager/record'

import {
  createPluginAddAction,
  createPluginInitializeAction,
  createPluginOperationAction,
  createPluginRemoveAction,
  createPluginUpdateAvailableAction,
} from '../actions/plugins'

export const sortPlugins = (ps: Plugin[]): Plugin[] => sortBy(ps, ['priority', 'packageName'])

// Records hold plain data only: module exports and windows live in the
// plugin-manager runtime registry, display elements are built on demand.
const toRecords = (ps: Plugin[]): Plugin[] => sortPlugins(ps.map(toPluginRecord))

/** Replace one stored plugin with an updated copy; unknown package names are ignored. */
const updatePlugin = (
  arr: Plugin[],
  packageName: string,
  update: (plugin: Plugin) => Plugin,
): Plugin[] | undefined => {
  const i = arr.findIndex((p) => p.packageName === packageName)
  const plugin = arr[i]
  if (!plugin) return undefined
  return toRecords([...arr.slice(0, i), update({ ...plugin }), ...arr.slice(i + 1)])
}

const pluginsSlice = createSlice({
  name: 'plugins',
  initialState: [] as Plugin[],
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(createPluginInitializeAction, (_state, { payload }) => toRecords(payload))
      .addCase(createPluginAddAction, (state, { payload: plugin }) => {
        const arr = current(state)
        const i = arr.findIndex((p) => p.packageName === plugin.packageName)
        if (i === -1) {
          return toRecords([...arr, plugin])
        }
        const newArr = [...arr]
        newArr[i] = plugin
        return toRecords(newArr)
      })
      .addCase(createPluginOperationAction, (state, { payload: { packageName, operation } }) =>
        updatePlugin(current(state), packageName, ({ operation: _previous, ...plugin }) =>
          operation ? { ...plugin, operation } : plugin,
        ),
      )
      .addCase(
        createPluginUpdateAvailableAction,
        (state, { payload: { packageName, latestVersion } }) =>
          updatePlugin(current(state), packageName, (plugin) => ({
            ...plugin,
            isOutdated: true,
            latestVersion,
          })),
      )
      .addCase(createPluginRemoveAction, (state, { payload: plugin }) => {
        const arr = current(state)
        const i = arr.findIndex((p) => p.packageName === plugin.packageName)
        if (i === -1) {
          return
        }
        return [...arr.slice(0, i), ...arr.slice(i + 1)]
      })
  },
})

export const reducer = pluginsSlice.reducer
