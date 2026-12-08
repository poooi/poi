/**
 * Browser shim for poi's synchronous, lazily-required Settings entry.
 *
 * `left-panel.tsx` defers the Settings mount with `require('../settings')`, and
 * the Settings page defers each subpage the same way. Storybook runs the real
 * renderer in a browser, where those Node-style requires have to resolve
 * synchronously, so the modules are imported here and registered with the story
 * `require` (see `shims/globals`). The preview imports `shims/globals` and the
 * story store before this module, so their runtime globals are already set.
 *
 * Production keeps its lazy `require` path; only the Storybook preview loads
 * these modules eagerly.
 */
import * as settingsEntry from '../../views/components/settings'
import * as settingsAbout from '../../views/components/settings/about'
import * as settingsAdvanced from '../../views/components/settings/advanced'
import * as settingsDisplay from '../../views/components/settings/display'
import * as settingsGaming from '../../views/components/settings/gaming'
import * as settingsMain from '../../views/components/settings/main'
import * as settingsNetwork from '../../views/components/settings/network'
import * as settingsPlugin from '../../views/components/settings/plugin'
import { registerStoryRequireModules } from './globals'

registerStoryRequireModules({
  '../settings': settingsEntry,
  './about': settingsAbout,
  './advanced': settingsAdvanced,
  './display': settingsDisplay,
  './gaming': settingsGaming,
  './main': settingsMain,
  './network': settingsNetwork,
  './plugin': settingsPlugin,
})
