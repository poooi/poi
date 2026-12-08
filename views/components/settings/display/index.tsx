import React from 'react'

import { SettingsPage } from '../components/section'
import { LayoutConfig } from './layout-config'
import { ResolutionConfig } from './resolution-config'
import { AppearanceConfig, IconsConfig, PanelsConfig } from './theme-config'

export const DisplayConfig = () => (
  <SettingsPage>
    <LayoutConfig />
    <AppearanceConfig />
    <PanelsConfig />
    <IconsConfig />
    <ResolutionConfig />
  </SettingsPage>
)
