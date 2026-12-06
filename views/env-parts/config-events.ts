import type { ConfigListener, ConfigStringPath, ConfigValue } from 'lib/config'

import { config as remoteConfig } from './config'

type ConfigSetListener = ConfigListener<'config.set'>
type ConfigDeleteListener = ConfigListener<'config.delete'>

export type ConfigChangeListener = (
  path: ConfigStringPath,
  value?: ConfigValue<ConfigStringPath>,
) => void
export type Unsubscribe = () => void

const setListeners = new Set<ConfigSetListener>()
const deleteListeners = new Set<ConfigDeleteListener>()

let remoteSetAttached = false
let remoteDeleteAttached = false
let remoteUnloadAttached = false

const notifySet: ConfigSetListener = (path, value) => {
  // Iterate over a snapshot so a listener can subscribe or unsubscribe while
  // the current event is being delivered.
  for (const listener of [...setListeners]) {
    try {
      listener(path, value)
    } catch (error) {
      console.error('Error in config.set listener', error)
    }
  }
}

const notifyDelete: ConfigDeleteListener = (path) => {
  for (const listener of [...deleteListeners]) {
    try {
      listener(path)
    } catch (error) {
      console.error('Error in config.delete listener', error)
    }
  }
}

function attachUnload(): void {
  if (remoteUnloadAttached || typeof window === 'undefined') return
  window.addEventListener('unload', detachAll)
  remoteUnloadAttached = true
}

function attachSet(): void {
  if (remoteSetAttached) return
  attachUnload()
  remoteConfig.addListener('config.set', notifySet)
  remoteSetAttached = true
}

function detachSet(): void {
  if (!remoteSetAttached) return
  remoteConfig.removeListener('config.set', notifySet)
  remoteSetAttached = false
}

function attachDelete(): void {
  if (remoteDeleteAttached) return
  attachUnload()
  remoteConfig.addListener('config.delete', notifyDelete)
  remoteDeleteAttached = true
}

function detachDelete(): void {
  if (!remoteDeleteAttached) return
  remoteConfig.removeListener('config.delete', notifyDelete)
  remoteDeleteAttached = false
}

/**
 * Subscribe a host module in this renderer process to `config.set`.
 *
 * All host subscribers share one remote listener; the returned function only
 * removes this local subscription (and the remote listener once the last local
 * subscriber is gone).
 */
export function subscribeConfigSet(listener: ConfigSetListener): Unsubscribe {
  setListeners.add(listener)
  attachSet()

  let active = true
  return () => {
    if (!active) return
    active = false
    setListeners.delete(listener)
    if (setListeners.size === 0) detachSet()
  }
}

/** Subscribe a host module in this renderer process to `config.delete`. */
export function subscribeConfigDelete(listener: ConfigDeleteListener): Unsubscribe {
  deleteListeners.add(listener)
  attachDelete()

  let active = true
  return () => {
    if (!active) return
    active = false
    deleteListeners.delete(listener)
    if (deleteListeners.size === 0) detachDelete()
  }
}

/**
 * Subscribe one callback to both `config.set` and `config.delete`.
 *
 * `value` is only provided for `config.set` events.
 */
export function subscribeConfigChange(listener: ConfigChangeListener): Unsubscribe {
  const unsubscribeSet = subscribeConfigSet((path, value) => listener(path, value))
  const unsubscribeDelete = subscribeConfigDelete((path) => listener(path))

  return () => {
    unsubscribeDelete()
    unsubscribeSet()
  }
}

function detachAll(): void {
  detachSet()
  detachDelete()
}
