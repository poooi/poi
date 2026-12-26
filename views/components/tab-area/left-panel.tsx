import type { Tabs } from '@blueprintjs/core'
import type { Plugin } from 'views/services/plugin-manager'

import { Position, Tab, Tooltip } from '@blueprintjs/core'
import React, { useLayoutEffect, useRef, useState } from 'react'
import FontAwesome from 'react-fontawesome'
import { useTranslation } from 'react-i18next'
import { useFitDensity, useTabIndicatorSync } from 'views/components/etc/use-tab-strip'
import { getPluginDisplayIcon } from 'views/services/plugin-manager/display'

import type { PluginWindowWrapHandle } from './plugin-window-wrapper'
import type { TabContentsUnionHandle } from './tab-contents-union'

import * as MAIN_VIEW from '../main'
import { icon as settingsIcon, name as settingsName, SETTINGS_TAB_KEY } from '../settings/metadata'
import * as SHIP_VIEW from '../ship'
import { PluginDrawer } from './plugin-drawer'
import { PluginWindowWrap } from './plugin-window-wrapper'
import { PluginWrap } from './plugin-wrapper'
import {
  NAV_DENSITIES,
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
import { isPluginTab } from './tab-keys'
import { usePluginDrawer } from './use-plugin-drawer'

/** An icon that names its tab in a tooltip once the nav has dropped the visible label. */
const NavIcon = ({
  icon,
  label,
  always = false,
  iconOnly,
}: {
  icon: React.ReactNode
  label: string
  /** show the tooltip at every density, for a tab that never has a visible label */
  always?: boolean
  iconOnly: boolean
}) => (
  <Tooltip
    disabled={!always && !iconOnly}
    position={Position.BOTTOM}
    content={label}
    hoverOpenDelay={200}
  >
    {icon}
  </Tooltip>
)

/**
 * Mounts the settings view only after its tab has been opened at least once,
 * then keeps it mounted. `active` is the tab key the tab area dispatches
 * (`activeMainTab`), which is also what `window.openSettings()` selects.
 */
let cachedSettingsClass: React.ComponentType | null = null

const SettingsView = ({ active }: { active: boolean }): React.ReactElement | null => {
  const [loaded, setLoaded] = useState(() => cachedSettingsClass !== null)

  useLayoutEffect(() => {
    if (!active || cachedSettingsClass !== null) return
    // Native `import('../settings')` cannot resolve the extensionless directory
    // (babel excludes transform-dynamic-import), so require the CJS module here
    // rather than during render: styled-components' dev check calls React.useState()
    // when module-level styled.* definitions run, which corrupts hooks during render.
    cachedSettingsClass = require('../settings').reactClass
    // eslint-disable-next-line react-hooks-js/set-state-in-effect
    setLoaded(true)
  }, [active])

  const Component = loaded ? cachedSettingsClass : null
  return Component ? <Component /> : null
}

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
  const { t, i18n } = useTranslation(['others', 'main', 'setting'])
  const defaultPluginIcon = <FontAwesome name="sitemap" />
  const defaultPluginTitle = t('others:Plugins')
  const pluginTitle = activePlugin.name || defaultPluginTitle

  const drawer = usePluginDrawer()

  const navFrameRef = useRef<HTMLDivElement>(null)
  const layoutKey = `${i18n.language}:${doubleTabbed}:${pluginTitle}`
  const density = useFitDensity(navFrameRef, '.bp6-tab-list', NAV_DENSITIES, layoutKey)
  useTabIndicatorSync(tabsRef, navFrameRef, layoutKey)
  const iconOnly = density === 'icon'

  const handleSelectTab = (key: string) => {
    drawer.dismiss()
    onSelectTab(key === 'plugin' ? activePluginName : key)
  }

  const handleDrawerSelect = (plugin: Plugin) => {
    drawer.close()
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

  const overviewLabel = t('main:Overview')
  const fleetLabel = t('main:Fleet')
  const settingsLabel = t('setting:Settings')

  // Overview and Fleet first. The single layout follows them with the plugin tab and its drawer
  // chevron, and settings as an icon at the trailing end; the double layout gives plugins their
  // own panel, which leaves room for settings to keep its label.
  const nav = (
    <div ref={navFrameRef}>
      <NavTabs
        id="top-nav"
        large
        selectedTabId={isPluginTab(activeMainTab) ? 'plugin' : activeMainTab}
        className="top-nav"
        onChange={handleSelectTab}
        ref={tabsRef}
      >
        <Tab
          key="main-view"
          id="main-view"
          aria-label={overviewLabel}
          icon={<NavIcon icon={MAIN_VIEW.icon} label={overviewLabel} iconOnly={iconOnly} />}
        >
          <span className="poi-nav-label">{MAIN_VIEW.displayName}</span>
        </Tab>
        <Tab
          key="ship-view"
          id="ship-view"
          aria-label={fleetLabel}
          icon={<NavIcon icon={SHIP_VIEW.icon} label={fleetLabel} iconOnly={iconOnly} />}
        >
          <span className="poi-nav-label">{SHIP_VIEW.displayName}</span>
        </Tab>
        {!doubleTabbed && (
          <Tab
            key="plugin"
            id="plugin"
            className="poi-nav-plugin"
            icon={getPluginDisplayIcon(activePlugin) || defaultPluginIcon}
          >
            <span className="poi-nav-plugin-label">{pluginTitle}</span>
          </Tab>
        )}
        {!doubleTabbed && (
          <PluginDropdownButton
            $compact
            aria-label={t('others:Plugins')}
            icon={drawer.isOpen ? 'cross' : 'chevron-down'}
            variant="minimal"
            active={drawer.isOpen}
            onClick={drawer.toggle}
            // @ts-expect-error RefObject<T|null> vs RefObject<T> — React 19 useRef compat
            ref={triggerRef}
          />
        )}
        {doubleTabbed ? (
          <Tab
            key={SETTINGS_TAB_KEY}
            id={SETTINGS_TAB_KEY}
            aria-label={settingsLabel}
            icon={<NavIcon icon={settingsIcon} label={settingsLabel} iconOnly={iconOnly} />}
          >
            <span className="poi-nav-label">{settingsLabel}</span>
          </Tab>
        ) : (
          <Tab
            key={SETTINGS_TAB_KEY}
            id={SETTINGS_TAB_KEY}
            className="poi-nav-utility"
            aria-label={settingsLabel}
            icon={<NavIcon icon={settingsIcon} label={settingsLabel} iconOnly={iconOnly} always />}
          />
        )}
      </NavTabs>
    </div>
  )

  return (
    <PoiTabContainer className="poi-tab-container">
      {nav}
      <PluginContentArea>
        {/* PluginContentWrapper is always rendered so TabContentsUnion ref never detaches */}
        <PluginContentWrapper $dimmed={drawer.isOpen} $noAnimation={drawer.noAnimation}>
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
        {!doubleTabbed && drawer.isMounted && (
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
      {windowModePluginContents}
    </PoiTabContainer>
  )
}
