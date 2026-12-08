import React from 'react'

import { SettingsPage } from '../components/section'
import { NotificationConfig } from './notification-config'
import { PreSortieConfig } from './pre-sortie-config'

export const GamingConfig = () => (
  <SettingsPage>
    <NotificationConfig />
    <PreSortieConfig />
  </SettingsPage>
)
