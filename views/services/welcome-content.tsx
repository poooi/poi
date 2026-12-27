import { Tabs, Tab } from '@blueprintjs/core'
import { map } from 'lodash'
import React from 'react'
import { useTranslation } from 'react-i18next'
import { Markdown as ReactMarkdown } from 'views/components/etc/markdown'
import { SuppressSettingAnchorsContext } from 'views/components/settings/components/anchor-context'
import { SwitchConfig } from 'views/components/settings/components/switch'
import { ResolutionConfig } from 'views/components/settings/display/resolution-config'
import { ProxiesConfig } from 'views/components/settings/network'

/**
 * Welcome dialog body. Kept in a separate module so its settings imports
 * (`SwitchConfig`, `ResolutionConfig`, the whole Network subpage) are only
 * loaded when the welcome dialog is actually shown on a first run or via
 * `window.toggleWelcomeDialog` in debug builds.
 */

const SWITCHES = [
  {
    label: 'Send data to Google Analytics',
    configName: 'poi.misc.analytics',
    defaultValue: true,
  },
  {
    label: 'Send program exceptions to poi team',
    configName: 'poi.misc.exceptionReporting',
    defaultValue: true,
  },
]

const WelcomeMessage = () => {
  const { t } = useTranslation('setting')
  return (
    <div>
      <ReactMarkdown
        source={String(t('others:welcome_markdown', { version: window.POI_VERSION }))}
      />
      <div>
        {map(SWITCHES, ({ label, configName, defaultValue }) => (
          <div key={configName}>
            <SwitchConfig label={t(label)} configName={configName} defaultValue={defaultValue} />
          </div>
        ))}
      </div>
    </div>
  )
}

const QuickSettings = () => (
  <SuppressSettingAnchorsContext.Provider value={true}>
    <div>
      <ResolutionConfig />
      <ProxiesConfig />
    </div>
  </SuppressSettingAnchorsContext.Provider>
)

const Content = () => {
  const { t } = useTranslation('others')
  return (
    <Tabs id="welcome-tabs">
      <Tab id="message" title={String(t('Message from poi team'))} panel={<WelcomeMessage />} />
      <Tab id="quick-settings" title={String(t('Quick settings'))} panel={<QuickSettings />} />
    </Tabs>
  )
}

export const renderWelcomeContent = (): React.ReactNode => <Content />
