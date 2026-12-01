import type { Config, ConfigPath } from 'lib/config'

import defaultConfig from 'lib/default-config'
import { cloneDeep, get, set, unset } from 'lodash'

interface StoryConfigEvents {
  'config.set': (path: string, value?: unknown) => void
  'config.delete': (path: string, value?: unknown) => void
}

type StoredListener = StoryConfigEvents[keyof StoryConfigEvents]

/**
 * In-memory replacement for `lib/config`. It keeps the same event contract as
 * the real main-process config so components that use `useSyncExternalStore`
 * (for example the icon set picker) react to toolbar changes.
 */
class StoryConfig {
  configData: Config = cloneDeep(defaultConfig)
  defaultConfigData: Config = cloneDeep(defaultConfig)
  private listeners: Partial<Record<keyof StoryConfigEvents, StoredListener[]>> = {}

  addListener = <E extends keyof StoryConfigEvents>(
    event: E,
    listener: StoryConfigEvents[E],
  ): void => {
    const listeners: StoredListener[] = this.listeners[event] ?? []
    listeners.push(listener)
    this.listeners[event] = listeners
  }

  on = this.addListener

  removeListener = <E extends keyof StoryConfigEvents>(
    event: E,
    listener: StoryConfigEvents[E],
  ): void => {
    const listeners = this.listeners[event]
    if (!listeners) return
    const index = listeners.indexOf(listener)
    if (index !== -1) listeners.splice(index, 1)
  }

  off = this.removeListener

  private emit = <E extends keyof StoryConfigEvents>(
    event: E,
    ...args: Parameters<StoryConfigEvents[E]>
  ): void => {
    this.listeners[event]?.forEach((listener) => {
      Reflect.apply(listener, undefined, args)
    })
  }

  get = (path: ConfigPath, value?: unknown): unknown => {
    if (path === '') return this.configData
    return get(this.configData, path, get(this.defaultConfigData, path, value))
  }

  getDefault = (path: ConfigPath, value?: unknown): unknown => {
    if (path === '') return this.defaultConfigData
    return get(this.defaultConfigData, path, value)
  }

  setDefault = (path: ConfigPath, value?: unknown): void => {
    if (value === undefined || get(this.defaultConfigData, path) !== undefined) return
    set(this.defaultConfigData, path, value)
  }

  set = (path: ConfigPath, value?: unknown): void => {
    if (get(this.configData, path) === value) return
    const pathToEmit = typeof path === 'string' ? path : [...path].join('.')
    const valueToSet = value ?? get(this.defaultConfigData, path)
    set(this.configData, path, valueToSet)
    this.emit('config.set', pathToEmit, valueToSet)
  }

  delete = (path: ConfigPath): void => {
    if (get(this.configData, path) === undefined) return
    const pathToEmit = typeof path === 'string' ? path : [...path].join('.')
    unset(this.configData, path)
    this.emit('config.delete', pathToEmit)
  }

  clear = (): void => {
    this.configData = cloneDeep(this.defaultConfigData)
  }

  /**
   * Replaces the in-memory configuration without emitting `config.set`.
   * `installStoryStore` calls this with the story's preloaded config so one
   * story's switches, radios and text inputs cannot leak into the next story.
   */
  reset = (data?: Config): void => {
    this.configData = cloneDeep(data ?? this.defaultConfigData)
  }
}

export const config = new StoryConfig()

Reflect.set(window, 'config', config)
window.language = String(config.get('poi.misc.language', 'en-US') ?? 'en-US')
