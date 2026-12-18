import type { McpNotification, McpNotificationPayload } from './mcp-bridge-contract'

/** How many notifications the feed keeps; older ones drop off. */
export const MCP_NOTIFICATION_LIMIT = 100

export interface McpNotificationFeed {
  push: (payload: McpNotificationPayload) => McpNotification
  /** Kept notifications newer than `after` (all of them without it), oldest first. */
  list: (after?: number) => McpNotification[]
  /**
   * Notifications newer than `after`, waiting up to `timeoutMs` for one to arrive. Without
   * `after`, waits for the next new one. Resolves with an empty list on timeout or abort.
   */
  wait: (
    after: number | undefined,
    timeoutMs: number,
    signal?: AbortSignal,
  ) => Promise<McpNotification[]>
  /** Called with each new notification. Returns a function that stops listening. */
  subscribe: (listener: (notification: McpNotification) => void) => () => void
  clear: () => void
}

/** The notifications poi forwarded to MCP clients, kept in memory only. */
export const createNotificationFeed = (
  limit = MCP_NOTIFICATION_LIMIT,
  now: () => Date = () => new Date(),
): McpNotificationFeed => {
  let items: McpNotification[] = []
  let nextId = 1
  const listeners = new Set<(notification: McpNotification) => void>()

  const list = (after?: number) =>
    after === undefined ? [...items] : items.filter((item) => item.id > after)

  const subscribe = (listener: (notification: McpNotification) => void) => {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  }

  return {
    push: (payload) => {
      const notification = { ...payload, id: nextId++, time: now().toISOString() }
      items = [...items, notification].slice(-limit)
      for (const listener of listeners) listener(notification)
      return notification
    },
    list,
    wait: (after, timeoutMs, signal) => {
      const baseline = after ?? items.at(-1)?.id ?? 0
      const ready = list(baseline)
      if (ready.length > 0 || signal?.aborted) return Promise.resolve(ready)
      return new Promise((resolve) => {
        const finish = () => {
          clearTimeout(timer)
          unsubscribe()
          signal?.removeEventListener('abort', finish)
          resolve(list(baseline))
        }
        const timer = setTimeout(finish, timeoutMs)
        const unsubscribe = subscribe(finish)
        signal?.addEventListener('abort', finish)
      })
    },
    subscribe,
    clear: () => {
      items = []
    },
  }
}
