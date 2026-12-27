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
