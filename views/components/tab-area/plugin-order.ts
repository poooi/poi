import { sortBy } from 'lodash'

interface OrderablePlugin {
  id: string
  priority?: number
}

/**
 * Sorts plugins by the user's arrangement (`poi.plugin.order`). Plugins the arrangement does
 * not name yet (newly installed, or every plugin before the first rearrange) follow it, ordered
 * as before rearranging existed: legacy favourites first, then by priority.
 */
export const sortPlugins = <P extends OrderablePlugin>(
  plugins: readonly P[],
  order: readonly string[] = [],
  favorite: Readonly<Record<string, boolean | undefined>> = {},
): P[] => {
  const rank = new Map(order.map((id, index) => [id, index]))
  return sortBy(plugins, [
    (plugin) => rank.get(plugin.id) ?? Number.POSITIVE_INFINITY,
    (plugin) => (favorite[plugin.id] ? 0 : 1),
    'priority',
  ])
}

/** Moves `id` to the position `targetId` holds, shifting the ids in between. */
export const movePluginId = (ids: readonly string[], id: string, targetId: string): string[] => {
  const from = ids.indexOf(id)
  const to = ids.indexOf(targetId)
  if (from < 0 || to < 0 || from === to) return [...ids]
  const next = [...ids]
  next.splice(from, 1)
  next.splice(to, 0, id)
  return next
}

/**
 * Writes a rearranged subset (the plugins the drawer lists) back into the full order, keeping
 * every unlisted plugin (e.g. a disabled one) in the slot it held.
 */
export const mergePluginOrder = (
  fullOrder: readonly string[],
  visibleOrder: readonly string[],
): string[] => {
  const visible = new Set(visibleOrder)
  const queue = [...visibleOrder]
  const merged = fullOrder.map((id) => (visible.has(id) ? (queue.shift() ?? id) : id))
  return [...merged, ...queue]
}
