import type { Tabs } from '@blueprintjs/core'
import type { Plugin } from 'views/services/plugin-manager'

import { Tab } from '@blueprintjs/core'
import React, { useMemo, useState } from 'react'
import FontAwesome from 'react-fontawesome'
import { useTranslation } from 'react-i18next'
import { getPluginDisplayIcon } from 'views/services/plugin-manager/display'

import type { PluginWindowWrapHandle } from './plugin-window-wrapper'
import type { TabContentsUnionHandle } from './tab-contents-union'

import * as MAIN_VIEW from '../main'
import {
  displayName as settingsDisplayName,
  icon as settingsIcon,
  name as settingsName,
  SETTINGS_TAB_KEY,
} from '../settings/metadata'
import * as SHIP_VIEW from '../ship'
import { PluginDrawer } from './plugin-drawer'
import { PluginWindowWrap } from './plugin-window-wrapper'
import { PluginWrap } from './plugin-wrapper'
import {
  NavTabs,
  PluginAppTabpane,
  PluginContentArea,
  PluginContentWrapper,
  PluginDropdownButton,
  PoiAppTabpane,
  PoiTabContainer,
  ShipViewTabpanel,
} from './styles'
import { TabContentsUnion } from './tab-contents-union'

const isPluginTab = (key: string): boolean =>
  !['main-view', 'ship-view', SETTINGS_TAB_KEY].includes(key)

/**
 * Mounts the settings view only after its tab has been opened at least once,
 * then keeps it mounted. `active` is the tab key the tab area dispatches
 * (`activeMainTab`), which is also what `window.openSettings()` selects.
 */
const SettingsView = ({ active }: { active: boolean }): React.ReactElement | null => {
  const [hasOpened, setHasOpened] = useState(active)
  // Render-time adjustment so a programmatic open mounts in the same commit.
  if (active && !hasOpened) setHasOpened(true)

  const shouldLoad = active || hasOpened
  const Component = useMemo(
    // Native `import('../settings')` cannot resolve the extensionless directory
    // (babel excludes transform-dynamic-import), so require the CJS module. It
    // works for both source (babel-hook) and `settings/index.js` builds.
    () => (shouldLoad ? require('../settings').reactClass : null),
    [shouldLoad],
  )

  return Component ? <Component /> : null
}

type DrawerState = 'closed' | 'open' | 'closing'

interface LeftPanelProps {
  doubleTabbed: boolean
  activeMainTab: string
  activePluginName: string
  activePlugin: Partial<Plugin>
  tabbedPlugins: Plugin[]
  listedPlugins: Plugin[]
  isWindowMode: (plugin: Plugin) => boolean
  onSelectTab: (key: string) => void
  onOpenWindow: (plugin: Plugin) => void
  handlePluginPin: (plugin: Plugin) => void
  windowModePlugins: Plugin[]
  pinConfig: Record<string, unknown>
  windowRefs: React.MutableRefObject<Record<string, PluginWindowWrapHandle | null>>
  onCloseWindow: (plugin: Plugin) => void
  getPinButton: (plugin: Plugin) => React.ReactElement
  tabsRef: React.RefObject<Tabs | null>
  tabKeyUnionRef: React.RefObject<TabContentsUnionHandle | null>
  mainTabKeyUnionRef: React.RefObject<TabContentsUnionHandle | null>
  triggerRef: React.RefObject<HTMLButtonElement | null>
}

export const LeftPanel = ({
  doubleTabbed,
  activeMainTab,
  activePluginName,
  activePlugin,
  tabbedPlugins,
  listedPlugins,
  isWindowMode,
  onSelectTab,
  onOpenWindow,
  handlePluginPin,
  windowModePlugins,
  pinConfig,
  windowRefs,
  onCloseWindow,
  getPinButton,
  tabsRef,
  tabKeyUnionRef,
  mainTabKeyUnionRef,
  triggerRef,
}: LeftPanelProps): React.ReactElement => {
  const { t } = useTranslation(['others'])
  const defaultPluginIcon = <FontAwesome name="sitemap" />
  const defaultPluginTitle = t('others:Plugins')

  const [drawerState, setDrawerState] = useState<DrawerState>('closed')

  const handleSelectTab = (key: string) => {
    setDrawerState('closed')
    onSelectTab(key === 'plugin' ? activePluginName : key)
  }

  const toggleDrawer = () => {
    if (drawerState === 'closed') setDrawerState('open')
    else if (drawerState === 'open') setDrawerState('closing')
  }

  const handleDrawerSelect = (plugin: Plugin) => {
    setDrawerState('closing')
    onSelectTab(plugin.id)
  }

  const pluginContents = tabbedPlugins.map((plugin) => (
    <PluginWrap key={plugin.id} plugin={plugin} container={PluginAppTabpane} />
  ))

  const windowModePluginContents = windowModePlugins.map((plugin) => (
    <PluginWindowWrap
      key={plugin.id}
      plugin={plugin}
      ref={(r) => {
        windowRefs.current[plugin.id] = r
      }}
      closeWindowPortal={() => onCloseWindow(plugin)}
      titleExtra={getPinButton(plugin)}
      pinned={!!pinConfig?.[plugin.id]}
    />
  ))

  const nav = (
    <NavTabs
      id="top-nav"
      large
      selectedTabId={isPluginTab(activeMainTab) ? 'plugin' : activeMainTab}
      className="top-nav"
      onChange={handleSelectTab}
      // @ts-expect-error RefObject<T|null> vs RefObject<T> — React 19 useRef compat
      ref={tabsRef}
    >
      <Tab key="main-view" id="main-view" icon={MAIN_VIEW.icon}>
        {MAIN_VIEW.displayName}
      </Tab>
      <Tab key="ship-view" id="ship-view" icon={SHIP_VIEW.icon}>
        {SHIP_VIEW.displayName}
      </Tab>
      {doubleTabbed && (
        <Tab key={SETTINGS_TAB_KEY} id={SETTINGS_TAB_KEY} icon={settingsIcon}>
          {settingsDisplayName}
        </Tab>
      )}
      {!doubleTabbed && (
        <Tab
          key="plugin"
          id="plugin"
          icon={getPluginDisplayIcon(activePlugin) || defaultPluginIcon}
        >
          {activePlugin.name || defaultPluginTitle}
        </Tab>
      )}
      {!doubleTabbed && (
        <PluginDropdownButton
          $compact
          icon={drawerState === 'open' ? 'cross' : 'chevron-down'}
          variant="minimal"
          active={drawerState === 'open'}
          onClick={toggleDrawer}
          // @ts-expect-error RefObject<T|null> vs RefObject<T> — React 19 useRef compat
          ref={triggerRef}
        />
      )}
      {!doubleTabbed && (
        <Tab
          className="half-width"
          key={SETTINGS_TAB_KEY}
          id={SETTINGS_TAB_KEY}
          // @ts-expect-error width is a non-standard prop passed to Tab
          width={12.5}
          icon={settingsIcon}
        />
      )}
    </NavTabs>
  )

  return (
    <PoiTabContainer className="poi-tab-container">
      {nav}
      <PluginContentArea>
        {/* PluginContentWrapper is always rendered so TabContentsUnion ref never detaches */}
        <PluginContentWrapper $dimmed={drawerState === 'open'}>
          <TabContentsUnion
            // @ts-expect-error RefObject<T|null> vs RefObject<T> — React 19 useRef compat
            ref={doubleTabbed ? mainTabKeyUnionRef : tabKeyUnionRef}
            activeTab={activeMainTab}
          >
            <PoiAppTabpane
              id={MAIN_VIEW.name}
              className="main-view poi-app-tabpane"
              key="main-view"
            >
              <MAIN_VIEW.reactClass />
            </PoiAppTabpane>
            <ShipViewTabpanel
              id={SHIP_VIEW.name}
              className="ship-view poi-app-tabpane"
              key="ship-view"
            >
              <SHIP_VIEW.reactClass />
            </ShipViewTabpanel>
            {!doubleTabbed && pluginContents}
            <PoiAppTabpane
              id={settingsName}
              className="settings-view poi-app-tabpane"
              key={SETTINGS_TAB_KEY}
            >
              <SettingsView active={activeMainTab === SETTINGS_TAB_KEY} />
            </PoiAppTabpane>
          </TabContentsUnion>
        </PluginContentWrapper>
        {!doubleTabbed && drawerState !== 'closed' && (
          <PluginDrawer
            plugins={listedPlugins}
            activeMainTab={activeMainTab}
            isWindowMode={isWindowMode}
            onOpenWindow={onOpenWindow}
            onSelectTab={onSelectTab}
            handlePluginPin={handlePluginPin}
            onSelect={handleDrawerSelect}
            onClose={() => {
              setDrawerState('closing')
              setTimeout(() => {
                setDrawerState((state) => (state === 'closing' ? 'closed' : state))
              }, 200)
            }}
            closing={drawerState === 'closing'}
            onCloseAnimationEnd={() => setDrawerState('closed')}
          />
        )}
      </PluginContentArea>
      {windowModePluginContents}
    </PoiTabContainer>
  )
}
