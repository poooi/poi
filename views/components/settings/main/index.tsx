import type { RootState } from 'views/redux/reducer-factory'

import { get } from 'lodash'
import React from 'react'
import { useSelector } from 'react-redux'

import { SettingsPage } from '../components/section'
import { KeyboardConfig } from './keyboard-config'
import { LanguageConfig } from './language-config'
import { NavigatorBar } from './navigator-bar'
import { ScreenshotConfig } from './screenshot-config'

/** The General tab. Storage, system and privacy options live in the Advanced tab. */
export const PoiConfig = () => {
  const refts = Number(useSelector((state: RootState) => get(state, 'layout.webview.refts', 0)))
  return (
    <SettingsPage>
      <NavigatorBar key={`isolate-game-window: ${refts}`} />
      <LanguageConfig />
      <KeyboardConfig />
      <ScreenshotConfig />
    </SettingsPage>
  )
}
