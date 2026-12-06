import React from 'react'
import FontAwesome from 'react-fontawesome'
import { Trans } from 'react-i18next'

/**
 * Key used by the tab area for the settings tab. It is also the value stored in
 * `ui.activeMainTab` when the tab is selected (including `window.openSettings()`,
 * which dispatches the same tab key), so the pane must gate on this — not on the
 * DOM `name` below.
 */
export const SETTINGS_TAB_KEY = 'settings'

/** DOM id of the settings tab pane. */
export const name = 'settings-view'

export const displayName = <Trans>setting:Settings</Trans>

export const icon = <FontAwesome name="cog" />
