import React from 'react'

import { LayoutConfig } from './layout-config'
import { ResolutionConfig } from './resolution-config'
import { ThemeConfig } from './theme-config'
import { ZoomingConfig } from './zooming-config'

export const DisplayConfig = () => (
  <div>
    <LayoutConfig />
    <ThemeConfig />
    <ZoomingConfig />
    <ResolutionConfig />
  </div>
)
