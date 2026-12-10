import { SETTINGS_TAB_KEY } from '../settings/metadata'

/** Every tab key that is not one of poi's own views names a plugin. */
export const isPluginTab = (key: string): boolean =>
  !['main-view', 'ship-view', SETTINGS_TAB_KEY].includes(key)
