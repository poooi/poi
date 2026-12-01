import type { RootState } from 'views/redux/reducer-factory'

import { installStoryStore } from './shims/views-create-store'

export type { RootState }

/**
 * Creates a fresh store for one story. Arrays are replaced wholesale rather
 * than merged index-by-index, so resource arrays and ship slots cannot retain
 * values from a previous story.
 */
export function createStoryStore(preloadedState?: Partial<RootState>) {
  return installStoryStore(preloadedState)
}
