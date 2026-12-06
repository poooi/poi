import type { Plugin } from 'views/services/plugin-manager/utils'

import { createSlice, current } from '@reduxjs/toolkit'
import { sortBy } from 'lodash'
import { toPluginRecord } from 'views/services/plugin-manager/record'
import { reduxSet } from 'views/utils/tools'

import {
  createPluginAddAction,
  createPluginChangeStatusAction,
  createPluginInitializeAction,
  createPluginRemoveAction,
} from '../actions/plugins'

export const sortPlugins = (ps: Plugin[]): Plugin[] => sortBy(ps, ['priority', 'packageName'])

// Records hold plain data only: module exports and windows live in the
// plugin-manager runtime registry, display elements are built on demand.
const toRecords = (ps: Plugin[]): Plugin[] => sortPlugins(ps.map(toPluginRecord))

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
      .addCase(createPluginChangeStatusAction, (state, { payload: { packageName, option } }) => {
        const arr = current(state)
        const i = arr.findIndex((p) => p.packageName === packageName)
        if (!arr[i]) {
          return
        }
        let pluginToUpdate = { ...arr[i] }
        for (const opt of option) {
          const { path, status } = opt
          // @ts-expect-error Plugin still types description / displayName as ReactNode, whose
          // recursive shape makes DeepKeyOfArray<Plugin> in reduxSet's strict overload circular.
          pluginToUpdate = reduxSet(pluginToUpdate, path.split('.'), status)
        }
        return toRecords([...arr.slice(0, i), pluginToUpdate, ...arr.slice(i + 1)])
      })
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
