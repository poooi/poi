import type { DeepKeyOf, DeepKeyOfArray, DeepValueOf, DeepValueOfArray } from 'shims/utils'

import CSON from 'cson'
import fs from 'fs-extra'
import { set, get, isEqual, keys, unset } from 'lodash'
import path from 'path'

import dbg from './debug'
import defaultConfig, { type Config } from './default-config'
import { migrateIconSettings } from './icon-set'
import { mergeConfig, warn } from './utils'

const { EXROOT } = global
const configPath = path.join(EXROOT, 'config.cson')

// Changes made within this window are written to disk together. The renderer
// reaches config through @electron/remote, so a synchronous write per set()
// used to block both processes.
// Not exported: this module must stay default-only (plus type exports), or
// babel-plugin-add-module-exports stops setting `module.exports = exports.default`
// and `require('./lib/config')` / `remote.require('./lib/config')` no longer
// return the config instance.
const CONFIG_SAVE_DELAY = 500

const DEFAULT_CONFIG_PATH_REGEXP = new RegExp(`^[${keys(defaultConfig).join('|')}]`)

export type { Config } from './default-config'
export type ConfigStringPath = DeepKeyOf<Config> | ''
export type ConfigArrayPath = DeepKeyOfArray<Config>
export type ConfigPath = ConfigStringPath | ConfigArrayPath
export type ConfigValue<Path extends ConfigPath> =
  // When Path is the full ConfigPath union (TypeScript error-recovery substitution),
  // return never so callers see `never` instead of the union of all config values.
  [ConfigPath] extends [Path]
    ? never
    : Path extends ''
      ? Config
      : Path extends DeepKeyOf<Config>
        ? DeepValueOf<Config, Path>
        : Path extends DeepKeyOfArray<Config>
          ? DeepValueOfArray<Config, Path>
          : never

export interface ConfigEventMap {
  'config.set': <P extends ConfigStringPath>(path: P, value: ConfigValue<P>) => void
  'config.delete': <P extends ConfigStringPath>(path: P) => void
}

export type ConfigListener<E extends keyof ConfigEventMap> = ConfigEventMap[E]

type StoredListener = ConfigListener<keyof ConfigEventMap>

class PoiConfig {
  configData: Config
  defaultConfigData: Config
  private listeners: Partial<Record<keyof ConfigEventMap, StoredListener[]>> = {}

  constructor() {
    this.configData = defaultConfig
    try {
      fs.accessSync(configPath, fs.constants.R_OK | fs.constants.W_OK)
      const stored: unknown = CSON.parseCSONFile(configPath)
      const migrated = migrateIconSettings(stored)
      this.configData = mergeConfig(defaultConfig, stored)
      if (migrated) this.save()
      dbg.log(`Config loaded from: ${configPath}`)
    } catch (e) {
      dbg.log(e)
    }
    this.defaultConfigData = defaultConfig
  }

  addListener = <E extends keyof ConfigEventMap>(event: E, listener: ConfigListener<E>): void => {
    ;(this.listeners[event] ??= [] as StoredListener[]).push(listener)
  }

  on = this.addListener

  private emit = <E extends keyof ConfigEventMap>(
    event: E,
    ...args: Parameters<ConfigEventMap[E]>
  ) => {
    this.listeners[event]?.forEach((listener) => {
      // @ts-expect-error the parameter is guaranteed to match the listener type for this event
      listener(...args)
    })
  }

  removeListener = <E extends keyof ConfigEventMap>(
    event: E,
    listener: ConfigListener<E>,
  ): void => {
    const arr = this.listeners[event]
    if (!arr) return
    const idx = arr.indexOf(listener)
    if (idx !== -1) arr.splice(idx, 1)
  }

  off = this.removeListener

  /**
   * get a config value at give path
   * @param {ConfigPath} path the given config location
   * @param value value to fallback if queried config is undefined
   */
  get = <
    const Path extends ConfigPath,
    const Value extends ConfigValue<Path> | undefined = undefined,
  >(
    path: Path,
    value?: Value,
  ): Value extends undefined ? ConfigValue<Path> : NonNullable<ConfigValue<Path>> => {
    if (path === '') {
      // @ts-expect-error the empty path is guaranteed to return the full config object, which matches the expected type
      return this.configData
    }
    if (dbg.isEnabled()) {
      const stringPath = Array.isArray(path) ? path.join('.') : `${path}`
      if (
        DEFAULT_CONFIG_PATH_REGEXP.test(stringPath) &&
        value !== undefined &&
        !isEqual(get(this.defaultConfigData, path), value)
      ) {
        warn('There might be a missing config default, check', stringPath, value)
      }
    }
    return get(this.configData, path, this.getDefault(path, value))
  }

  /**
   * get default config value at give path
   * @param {ConfigPath} path the given config location
   */
  getDefault = <
    const Path extends ConfigPath,
    const Value extends ConfigValue<Path> | undefined = undefined,
  >(
    path: Path,
    value?: Value,
  ): Value extends undefined ? ConfigValue<Path> : NonNullable<ConfigValue<Path>> => {
    if (path === '') {
      // @ts-expect-error the empty path is guaranteed to return the full config object, which matches the expected type
      return this.defaultConfigData
    }
    return get(this.defaultConfigData, path, value)
  }

  /**
   * set a config value at give path
   * @param {ConfigPath} path the given config location
   * @param value value to overwrite, if the path belongs to poi's default config, will reset to default value
   */
  set = <const Path extends ConfigPath>(path: Path, value?: ConfigValue<Path>): void => {
    if (get(this.configData, path) === value) {
      return
    }
    const pathToEmit = Array.isArray(path) ? path.join('.') : path
    const valueToSet = value ?? this.getDefault(path)
    set(this.configData, path, valueToSet)
    // @ts-expect-error the value is guaranteed to match the listener type for this event
    this.emit('config.set', pathToEmit, valueToSet)
    this.save()
  }

  /**
   * set a config value only when it is not set (addition only)
   * @param {ConfigPath} path the given config location
   * @param value value to overwrite, leaving undefined will remove the config
   */
  setDefault = <const Path extends ConfigPath>(path: Path, value?: ConfigValue<Path>): void => {
    if (this.get(path) === undefined) {
      this.set(path, value)
    }
  }

  /**
   * remove a config at given path
   * @param {ConfigPath} path path to remove
   */
  delete = (path: ConfigPath) => {
    if (typeof this.get(path) !== 'undefined') {
      unset(this.configData, path)
      const pathToEmit = Array.isArray(path) ? path.join('.') : path
      // @ts-expect-error the parameter is guaranteed to match the listener type for this event
      this.emit('config.delete', pathToEmit)
      this.save()
    }
  }

  private saveTimer: ReturnType<typeof setTimeout> | undefined
  private dirty = false
  // Each write takes a number; an async write that has been overtaken by a
  // newer one (e.g. flushSync() at exit) must not rename its older data over it.
  private writeSeq = 0
  private writeChain: Promise<void> = Promise.resolve()
  private writesInFlight = 0

  /**
   * Schedule a save of the current config. Changes made within
   * CONFIG_SAVE_DELAY ms are coalesced into one asynchronous, atomic write.
   * Use flush() or flushSync() when the data must be on disk now.
   */
  save = () => {
    this.dirty = true
    if (this.saveTimer) {
      return
    }
    this.saveTimer = setTimeout(() => {
      this.saveTimer = undefined
      void this.flush()
    }, CONFIG_SAVE_DELAY)
  }

  /** Whether a change is not on disk yet, including one being written now. */
  hasPendingSave = () => this.dirty || this.writesInFlight > 0

  /** Write any pending change now; resolves once it is on disk. */
  flush = (): Promise<void> => {
    this.clearSaveTimer()
    this.writeChain = this.writeChain.then(this.writeIfDirty)
    return this.writeChain
  }

  /**
   * Write any pending change synchronously. Only for shutdown paths that
   * cannot wait for flush(), such as process `exit`.
   */
  flushSync = () => {
    this.clearSaveTimer()
    if (!this.dirty) {
      return
    }
    this.dirty = false
    const seq = ++this.writeSeq
    const tmpPath = getTmpPath(seq)
    const data = this.serialize()
    try {
      fs.writeFileSync(tmpPath, data)
      try {
        fs.renameSync(tmpPath, configPath)
      } catch (e) {
        // The target may be locked (antivirus, an editor) on Windows: fall
        // back to writing it in place rather than losing the change.
        warn('Config: atomic replace failed, writing in place', e)
        fs.writeFileSync(configPath, data)
        removeQuietlySync(tmpPath)
      }
    } catch (e) {
      this.dirty = true
      console.warn(e)
    }
  }

  private clearSaveTimer = () => {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer)
      this.saveTimer = undefined
    }
  }

  private serialize = () => CSON.stringify(this.configData, undefined, 2)

  private writeIfDirty = async () => {
    if (!this.dirty) {
      return
    }
    this.dirty = false
    const seq = ++this.writeSeq
    const tmpPath = getTmpPath(seq)
    const data = this.serialize()
    this.writesInFlight += 1
    try {
      await fs.writeFile(tmpPath, data)
      if (seq !== this.writeSeq) {
        // A newer write already replaced the file.
        await removeQuietly(tmpPath)
        return
      }
      try {
        await fs.rename(tmpPath, configPath)
      } catch (e) {
        warn('Config: atomic replace failed, writing in place', e)
        await fs.writeFile(configPath, data)
        await removeQuietly(tmpPath)
      }
    } catch (e) {
      // Keep the change pending so the next save or the exit flush retries it.
      this.dirty = true
      console.warn(e)
    } finally {
      this.writesInFlight -= 1
    }
  }
}

const getTmpPath = (seq: number) => `${configPath}.${process.pid}.${seq}.tmp`

const removeQuietly = async (file: string) => {
  try {
    await fs.remove(file)
  } catch (_e) {
    // a stray temp file is harmless
  }
}

const removeQuietlySync = (file: string) => {
  try {
    fs.removeSync(file)
  } catch (_e) {
    // a stray temp file is harmless
  }
}

const config = new PoiConfig()

export type ConfigInstance = typeof config

export default config
