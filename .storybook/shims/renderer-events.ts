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

const createUpdaterMessage = (event: string, payload?: unknown): Record<string, unknown> => {
  if (event === 'download-progress' || event === 'update-downloaded') {
    return { event, snapshot: payload }
  }
  if (event === 'error') {
    return { event, message: payload }
  }
  return { event }
}

/** Deliver an updater event through the bridge the renderer now consumes. */
export const emitUpdaterEvent = (event: string, payload?: unknown): void => {
  // ipcRenderer listeners receive (event, message); the event object itself is
  // not part of the updater contract.
  emitRendererEvent('updater::event', {}, createUpdaterMessage(event, payload))
}
