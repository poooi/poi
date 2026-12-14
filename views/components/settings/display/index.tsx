import React from 'react'

import { SettingsPage } from '../components/section'
import { ControlBarConfig } from './control-bar-config'
import { LayoutConfig } from './layout-config'
import { ResolutionConfig } from './resolution-config'
import { AppearanceConfig, IconsConfig, PanelsConfig } from './theme-config'

export const DisplayConfig = () => (
  <SettingsPage>
    <LayoutConfig />
    <AppearanceConfig />
    <PanelsConfig />
    <ControlBarConfig />
    <IconsConfig />
    <ResolutionConfig />
  </SettingsPage>
)
