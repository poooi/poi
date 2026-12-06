type Listener = (...args: unknown[]) => void

const listeners = new Map<string, Set<Listener>>()

export const addRendererListener = (channel: string, listener: Listener): void => {
  const channelListeners = listeners.get(channel) ?? new Set<Listener>()
  channelListeners.add(listener)
  listeners.set(channel, channelListeners)
}

export const removeRendererListener = (channel: string, listener: Listener): void => {
  listeners.get(channel)?.delete(listener)
}

export const removeAllRendererListeners = (channel: string): void => {
  listeners.delete(channel)
}

/**
 * Deliver an IPC message the main process would normally send, so stories can
 * exercise components whose only entry point is an Electron channel.
 */
export const emitRendererEvent = (channel: string, ...args: unknown[]): void => {
  listeners.get(channel)?.forEach((listener) => listener(...args))
}

/** Deliver an updater event through the bridge the renderer now consumes. */
export const emitUpdaterEvent = (event: string, payload?: unknown): void => {
  if (event === 'download-progress' || event === 'update-downloaded') {
    emitRendererEvent('updater::event', { event, snapshot: payload })
    return
  }
  if (event === 'error') {
    emitRendererEvent('updater::event', { event, message: payload })
    return
  }
  emitRendererEvent('updater::event', { event })
}
