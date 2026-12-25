import { createContext, useContext } from 'react'

/**
 * When true (for example inside the first-run welcome dialog, which reuses
 * settings controls), setting rows omit DOM anchor IDs so they never collide
 * with the real settings view.
 */
export const SuppressSettingAnchorsContext = createContext(false)

export const useSettingAnchor = (id?: string): string | undefined => {
  const suppressed = useContext(SuppressSettingAnchorsContext)
  return suppressed ? undefined : id
}

/**
 * Anchor IDs of currently modified active settings, provided by the settings
 * shell once the default baseline has been loaded.
 */
export const ModifiedAnchorsContext = createContext<ReadonlySet<string>>(new Set())

export const useIsAnchorModified = (anchor?: string): boolean => {
  const modified = useContext(ModifiedAnchorsContext)
  return anchor !== undefined && modified.has(anchor)
}
