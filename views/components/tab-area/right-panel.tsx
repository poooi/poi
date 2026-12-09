import type { Plugin } from 'views/services/plugin-manager'

import React from 'react'
import FontAwesome from 'react-fontawesome'
import { useTranslation } from 'react-i18next'
import { getPluginDisplayIcon } from 'views/services/plugin-manager/display'

import type { TabContentsUnionHandle } from './tab-contents-union'

import { PluginDrawer } from './plugin-drawer'
import { NoPluginPlaceholder } from './plugin-dropdown-content'
import { PluginWrap } from './plugin-wrapper'
import {
  PluginAppTabpane,
  PluginContentArea,
  PluginContentWrapper,
  PluginDropdownButton,
  PluginNameContainer,
  PoiTabContainer,
} from './styles'
import { TabContentsUnion } from './tab-contents-union'
import { usePluginDrawer } from './use-plugin-drawer'

interface RightPanelProps {
  activePluginName: string
  activePlugin: Partial<Plugin>
  tabbedPlugins: Plugin[]
  listedPlugins: Plugin[]
  activeMainTab: string
  isWindowMode: (plugin: Plugin) => boolean
  onOpenWindow: (plugin: Plugin) => void
  onSelectTab: (key: string) => void
  handlePluginPin: (plugin: Plugin) => void
  tabKeyUnionRef: React.RefObject<TabContentsUnionHandle>
  triggerRef: React.RefObject<HTMLButtonElement>
}

export const RightPanel = ({
  activePluginName,
  activePlugin,
  tabbedPlugins,
  listedPlugins,
  activeMainTab,
  isWindowMode,
  onOpenWindow,
  onSelectTab,
  handlePluginPin,
  tabKeyUnionRef,
  triggerRef,
}: RightPanelProps): React.ReactElement => {
  const { t } = useTranslation(['others'])
  const defaultPluginIcon = <FontAwesome name="sitemap" />
  const defaultPluginTitle = t('others:Plugins')

  const drawer = usePluginDrawer()

  const handleDrawerSelect = (plugin: Plugin) => {
    drawer.close()
    onSelectTab(plugin.id)
  }

  const pluginContents = tabbedPlugins.map((plugin) => (
    <PluginWrap key={plugin.id} plugin={plugin} container={PluginAppTabpane} />
  ))

  return (
    <PoiTabContainer className="poi-tab-container">
      <PluginDropdownButton
        ref={triggerRef}
        variant="minimal"
        size="large"
        endIcon={drawer.isOpen ? 'cross' : 'chevron-down'}
        active={drawer.isOpen}
        onClick={drawer.toggle}
        text={
          <PluginNameContainer>
            {getPluginDisplayIcon(activePlugin) || defaultPluginIcon}
            {activePlugin.name || defaultPluginTitle}
          </PluginNameContainer>
        }
      />
      <PluginContentArea>
        {/* PluginContentWrapper is always rendered so TabContentsUnion ref never detaches */}
        <PluginContentWrapper $dimmed={drawer.isOpen} $noAnimation={drawer.noAnimation}>
          <TabContentsUnion
            ref={tabKeyUnionRef}
            activeTab={pluginContents.length ? activePluginName : 'no-plugin'}
          >
            {pluginContents.length ? pluginContents : <NoPluginPlaceholder key="no-plugin" />}
          </TabContentsUnion>
        </PluginContentWrapper>
        {drawer.isMounted && (
          <PluginDrawer
            plugins={listedPlugins}
            activeMainTab={activeMainTab}
            isWindowMode={isWindowMode}
            onOpenWindow={onOpenWindow}
            onSelectTab={onSelectTab}
            handlePluginPin={handlePluginPin}
            onSelect={handleDrawerSelect}
            {...drawer.drawerProps}
          />
        )}
      </PluginContentArea>
    </PoiTabContainer>
  )
}
