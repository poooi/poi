import { createContext, useContext } from 'react'

export interface PluginRearrangeState {
  /** Whether the drawer is in rearrange mode. */
  rearranging: boolean
  /** Id of the plugin being dragged, if any. */
  draggingId: string | null
  toggle: () => void
  /** Called by the dragged tile. Drop targets are handled by the grid. */
  onDragStart: (id: string) => void
  /** Ends a drag; one that was not dropped on the grid (or cancelled with Esc) reverts. */
  onDragEnd: () => void
}

/**
 * Rearrange mode of the plugin drawer. Lives in the drawer, so closing the drawer ends it.
 * Without a provider (e.g. the legacy dropdown) rearranging is unavailable.
 */
export const PluginRearrangeContext = createContext<PluginRearrangeState | null>(null)

export const usePluginRearrange = () => useContext(PluginRearrangeContext)
