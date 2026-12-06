import { isValidElement } from 'react'
import {
  createPluginAddAction,
  createPluginChangeStatusAction,
  createPluginInitializeAction,
} from 'views/redux/actions/plugins'
import { reducer } from 'views/redux/plugins'
import { describe, expect, it } from 'vitest'

import type { Plugin } from '../types'

import { toPluginRecord } from '../record'
import { setPluginRuntime, splitPluginModule, takePluginRuntime } from '../runtime'

const PluginView = () => null

const createPlugin = (packageName: string, overrides: Partial<Plugin> = {}): Plugin => ({
  packageData: { name: packageName },
  packageName,
  name: packageName,
  id: packageName,
  author: 'poi',
  link: '',
  description: 'a plugin',
  pluginPath: `/plugins/node_modules/${packageName}`,
  icon: 'fa/star',
  version: '1.0.0',
  latestVersion: '1.0.0',
  earliestCompatibleMain: '0.0.0',
  lastApiVer: '1.0.0',
  priority: 0,
  enabled: true,
  isExtra: false,
  isInstalled: true,
  isUpdating: false,
  needRollback: false,
  isOutdated: false,
  timestamp: 0,
  ...overrides,
})

describe('splitPluginModule', () => {
  it('keeps plain data and moves everything else to the exports', () => {
    const memoComponent = { $$typeof: Symbol.for('react.memo'), type: PluginView }
    const instance = new (class Store {})()
    const { data, exports } = splitPluginModule({
      reactClass: PluginView,
      settingsClass: memoComponent,
      store: instance,
      windowOptions: { width: 600, webPreferences: { zoomFactor: 1 } },
      nested: { handler: () => undefined },
      windowMode: true,
      switchPluginPath: ['/kcsapi/api_port/port'],
      title: null,
    })

    expect(data).toEqual({
      windowOptions: { width: 600, webPreferences: { zoomFactor: 1 } },
      windowMode: true,
      switchPluginPath: ['/kcsapi/api_port/port'],
      title: null,
    })
    expect(Object.keys(exports).sort()).toEqual(['nested', 'reactClass', 'settingsClass', 'store'])
  })

  it('returns nothing for a module that is not an object', () => {
    expect(splitPluginModule(PluginView)).toEqual({ data: {}, exports: {} })
  })
})

describe('toPluginRecord', () => {
  it('stores data only, and serializes cleanly', () => {
    const record = toPluginRecord(
      createPlugin('poi-plugin-a', {
        reactClass: PluginView,
        displayName: 'A',
        // @ts-expect-error a stray window handle, as an older caller might pass one
        pluginWindow: { show: () => undefined },
      }),
    )

    for (const key of ['reactClass', 'displayName', 'pluginWindow']) {
      expect(Object.hasOwn(record, key)).toBe(false)
    }
    expect(record.packageName).toBe('poi-plugin-a')
    expect(JSON.parse(JSON.stringify(record))).toEqual({ ...record })
  })

  it('keeps the identity of a record', () => {
    const record = toPluginRecord(createPlugin('poi-plugin-a'))
    expect(toPluginRecord(record)).toBe(record)
  })

  it('answers legacy reads from the runtime registry and the display helpers', () => {
    const record = toPluginRecord(createPlugin('poi-plugin-legacy-read'))
    expect(record.reactClass).toBeUndefined()

    setPluginRuntime('poi-plugin-legacy-read', {
      exports: { reactClass: PluginView },
      windows: new Set(),
    })
    try {
      expect(record.reactClass).toBe(PluginView)
      expect(isValidElement(record.displayIcon)).toBe(true)
      expect(isValidElement(record.displayName)).toBe(true)
      // A copy made by spreading carries the data, not the getters.
      expect({ ...record }).not.toHaveProperty('reactClass')
    } finally {
      takePluginRuntime('poi-plugin-legacy-read')
    }
    expect(record.reactClass).toBeUndefined()
  })
})

describe('plugins reducer', () => {
  it('stores records without module exports', () => {
    const state = reducer(
      [],
      createPluginAddAction(createPlugin('poi-plugin-a', { reactClass: PluginView })),
    )

    expect(state).toHaveLength(1)
    expect(Object.hasOwn(state[0] ?? {}, 'reactClass')).toBe(false)
  })

  it('keeps unchanged records when another plugin changes', () => {
    const initial = reducer(
      [],
      createPluginInitializeAction([createPlugin('poi-plugin-a'), createPlugin('poi-plugin-b')]),
    )
    const next = reducer(
      initial,
      createPluginChangeStatusAction({
        packageName: 'poi-plugin-b',
        option: [{ path: 'isUpdating', status: true }],
      }),
    )

    expect(next[0]).toBe(initial[0])
    expect(next[1]).not.toBe(initial[1])
    expect(next[1]?.isUpdating).toBe(true)
  })
})
