import { Position, Tabs, Tab, Tooltip } from '@blueprintjs/core'
import { map } from 'lodash'
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import FontAwesome from 'react-fontawesome'
import { useTranslation } from 'react-i18next'
import { useSelector } from 'react-redux'
import { styled } from 'styled-components'
import { useFitDensity, useTabIndicatorSync } from 'views/components/etc/use-tab-strip'

import {
  notifySettingsAnchor,
  SETTINGS_TAB_ABOUT,
  SETTINGS_TAB_ADVANCED,
  SETTINGS_TAB_DISPLAY,
  SETTINGS_TAB_GAMING,
  SETTINGS_TAB_GENERAL,
  SETTINGS_TAB_NETWORK,
  SETTINGS_TAB_PLUGINS,
  subscribeSettingsPage,
  type SettingsPageRequest,
} from './navigation'
import {
  filterSettingsCatalog,
  isSettingModified,
  parseSettingsQuery,
  type DiffOptions,
} from './search-filter'
import { SETTINGS_CATALOG, type SettingCatalogEntry } from './settings-catalog'
import { SettingsSearchBar, SettingsSearchResults } from './settings-search'

export { displayName, icon, name } from './metadata'

const TABS: Array<{
  id: number
  title: string
  icon: string
  /** Required on first visit only; loading every subpage up front would put the
   * plugin manager / node-fetch / update logic back on the startup path. */
  load: () => React.ComponentType
}> = [
  {
    id: SETTINGS_TAB_GENERAL,
    title: 'General',
    icon: 'wrench',
    load: () => require('./main').PoiConfig,
  },
  {
    id: SETTINGS_TAB_GAMING,
    title: 'Gaming',
    icon: 'gamepad',
    load: () => require('./gaming').GamingConfig,
  },
  {
    id: SETTINGS_TAB_DISPLAY,
    title: 'Display',
    icon: 'television',
    load: () => require('./display').DisplayConfig,
  },
  {
    id: SETTINGS_TAB_NETWORK,
    title: 'Network',
    icon: 'link',
    load: () => require('./network').NetworkConfig,
  },
  {
    id: SETTINGS_TAB_PLUGINS,
    title: 'Plugins',
    icon: 'puzzle-piece',
    load: () => require('./plugin').PluginConfig,
  },
  {
    id: SETTINGS_TAB_ADVANCED,
    title: 'Advanced',
    icon: 'sliders',
    load: () => require('./advanced').AdvancedSettings,
  },
  {
    id: SETTINGS_TAB_ABOUT,
    title: 'About',
    icon: 'question-circle',
    load: () => require('./about').About,
  },
]

const loadedTabCache = new Map<number, React.ComponentType>()

const loadTabComponent = (id: number): React.ComponentType | undefined => {
  const cached = loadedTabCache.get(id)
  if (cached) return cached
  const tab = TABS.find((item) => item.id === id)
  if (!tab) return undefined
  const loaded = tab.load()
  loadedTabCache.set(id, loaded)
  return loaded
}

/**
 * How much of each tab the strip can show. Labels vary a lot by language (Japanese ones are
 * roughly twice as wide as English), so the strip measures itself and steps down until it fits:
 * icon beside label, then label under icon in smaller type, then icons alone with tooltips.
 * Every level keeps all tabs the same size, so selecting a tab never shifts the strip.
 */
type Density = 'inline' | 'stacked' | 'icon'
const DENSITIES: readonly [Density, ...Density[]] = ['inline', 'stacked', 'icon']

const SettingsTabs = styled(Tabs as React.ComponentType<React.ComponentProps<typeof Tabs>>)`
  height: 100%;
  display: flex;
  flex-direction: column;

  .bp6-tab-list {
    flex: none;
    gap: 2px;
    overflow: hidden;
  }

  .bp6-tab {
    flex: 1 1 0;
    min-width: max-content;
    display: flex;
    justify-content: center;
    align-items: center;
    gap: 6px;
    margin-right: 0;
    padding: 0 4px;
    white-space: nowrap;
  }

  /* sized so every locale's labels still fit a 360px panel (the narrowest poi allows) */
  .bp6-tab-list[data-density='stacked'] {
    gap: 0;
  }

  .bp6-tab-list[data-density='stacked'] .bp6-tab {
    flex-direction: column;
    gap: 2px;
    padding: 4px;
    font-size: 11px;
    line-height: 1.2;
  }

  /* Blueprint's icon margin assumes a row; stacked, it would pull the icon off the label's center */
  .bp6-tab-list[data-density='stacked'] .bp6-tab-icon {
    margin-right: 0;
  }

  .bp6-tab-list[data-density='icon'] .poi-settings-tab-label {
    display: none;
  }

  .bp6-tab-panel {
    flex: 1;
    min-height: 0;
    margin: 0;
    overflow-y: scroll;
    padding: 1px 2px;
  }

  /* side rail: a wide, short panel keeps its height for settings instead of a second tab bar */
  &.bp6-vertical {
    flex-direction: row;
  }

  &.bp6-vertical > .bp6-tab-list {
    flex: none;
    width: max-content;
    max-width: 180px;
    gap: 2px;
    padding: 6px 8px 6px 2px;
    overflow-y: auto;
    border-right: 1px solid rgb(128 128 128 / 0.2);
  }

  &.bp6-vertical > .bp6-tab-list .bp6-tab {
    flex: none;
    justify-content: flex-start;
    min-width: 0;
    width: 100%;
    padding: 0 10px;
    gap: 8px;
  }

  &.bp6-vertical > .bp6-tab-list .poi-settings-tab-label {
    overflow: hidden;
    text-overflow: ellipsis;
  }
`

/** Width and height at which the settings nav moves from a top strip to a side rail. */
const RAIL_MIN_WIDTH = 720
const RAIL_MAX_HEIGHT = 560
// how long a settings-page request waits for its anchor to be laid out, and how often it looks
const ANCHOR_WAIT_MS = 3000
const ANCHOR_POLL_MS = 50
const HIGHLIGHT_MS = 2000

const TabStripFrame = styled.div`
  display: flex;
  flex-direction: column;
  height: 100%;
`

const TabsHost = styled.div<{ $hidden: boolean }>`
  flex: ${({ $hidden }) => ($hidden ? '0 0 0' : '1')};
  min-height: 0;
  height: ${({ $hidden }) => ($hidden ? '0' : 'auto')};
  overflow: ${({ $hidden }) => ($hidden ? 'hidden' : 'visible')};
  content-visibility: ${({ $hidden }) => ($hidden ? 'hidden' : 'visible')};
`

/**
 * The vertical layout gives the panel the window's width but only a strip of its height, so
 * there the nav goes to a side rail. Measured on the panel itself, not the window, because a
 * split tab area or the overlay panel can be narrow inside a wide window.
 */
const useSideRail = (frameRef: React.RefObject<HTMLDivElement | null>) => {
  const [rail, setRail] = useState(false)

  useLayoutEffect(() => {
    const frame = frameRef.current
    if (!frame) return
    const measure = () => {
      const { clientWidth, clientHeight } = frame
      // A hidden pane reports no size; keep the last pick.
      if (clientWidth === 0 || clientHeight === 0) return
      setRail(clientWidth >= RAIL_MIN_WIDTH && clientHeight <= RAIL_MAX_HEIGHT)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(frame)
    return () => observer.disconnect()
  }, [frameRef])

  return rail
}

type ConfigRootState = { config?: Record<string, unknown> }

const SettingsComponent = () => {
  const { t, i18n } = useTranslation(['setting'])
  const liveConfig = useSelector((state: ConfigRootState) => state.config ?? {})
  const [activeTab, setActiveTab] = useState<number>(SETTINGS_TAB_GENERAL)
  // Subpages are loaded on first visit outside React render (styled-components'
  // dev check calls React.useState() when module-level styled.* definitions run).
  // Loaded tabs stay in `loadedTabs` forever so switching back keeps their state.
  const [loadedTabs, setLoadedTabs] = useState<ReadonlySet<number>>(
    () => new Set(loadedTabCache.keys()),
  )
  const [searchQuery, setSearchQuery] = useState('')
  const [modifiedOnlyToggle, setModifiedOnlyToggle] = useState(false)
  const frameRef = useRef<HTMLDivElement>(null)
  const tabsRef = useRef<Tabs | null>(null)
  const scrollTimerRef = useRef<number>(0)
  const highlightTimerRef = useRef<number>(0)
  const highlightedElRef = useRef<HTMLElement | null>(null)
  const rail = useSideRail(frameRef)
  // the rail lists tabs top to bottom, so every label fits beside its icon
  const density = useFitDensity(frameRef, '.bp6-tab-list', DENSITIES, i18n.language, !rail)
  useTabIndicatorSync(tabsRef, frameRef, `${i18n.language}:${rail}`)

  const diffOptions = useMemo<DiffOptions>(
    () => ({
      defaultLanguage: typeof window.language === 'string' ? window.language : undefined,
      defaultMirror:
        typeof navigator !== 'undefined' && navigator.language === 'zh-CN' ? 'taobao' : 'npm',
    }),
    [],
  )

  const parsedQuery = useMemo(
    () => parseSettingsQuery(searchQuery, modifiedOnlyToggle),
    [searchQuery, modifiedOnlyToggle],
  )
  const isSearching = searchQuery.trim() !== '' || modifiedOnlyToggle

  const modifiedCount = useMemo(
    () =>
      SETTINGS_CATALOG.reduce(
        (count, entry) => count + (isSettingModified(entry, liveConfig, diffOptions) ? 1 : 0),
        0,
      ),
    [liveConfig, diffOptions],
  )

  const searchResults = useMemo(() => {
    if (!isSearching) return []
    return filterSettingsCatalog(
      SETTINGS_CATALOG,
      liveConfig,
      searchQuery,
      modifiedOnlyToggle,
      (key, options) => String(t(key, options)),
      diffOptions,
    )
  }, [isSearching, liveConfig, searchQuery, modifiedOnlyToggle, t, diffOptions])

  useLayoutEffect(() => {
    if (loadedTabs.has(activeTab)) return
    const loaded = loadTabComponent(activeTab)
    if (!loaded) return
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoadedTabs((prev) => {
      if (prev.has(activeTab)) return prev
      const next = new Set(prev)
      next.add(activeTab)
      return next
    })
  }, [activeTab, loadedTabs])

  const selectTab = useCallback((id: number) => {
    setActiveTab(id)
  }, [])

  const applyHighlight = useCallback((target: HTMLElement) => {
    window.clearTimeout(highlightTimerRef.current)
    if (highlightedElRef.current) {
      delete highlightedElRef.current.dataset.settingsHighlight
    }
    target.dataset.settingsHighlight = 'true'
    highlightedElRef.current = target
    highlightTimerRef.current = window.setTimeout(() => {
      if (highlightedElRef.current === target) {
        delete target.dataset.settingsHighlight
        highlightedElRef.current = null
      }
    }, HIGHLIGHT_MS)
  }, [])

  const navigateToRequest = useCallback(
    ({ tabId, anchor, fallbackAnchor }: SettingsPageRequest) => {
      selectTab(tabId)
      if (!anchor) return
      notifySettingsAnchor(anchor)
      // The page may load on this switch, however long that takes: wait until the anchor is
      // laid out (hidden pages keep a 0px box), giving up after a few seconds.
      window.clearTimeout(scrollTimerRef.current)
      const deadline = Date.now() + ANCHOR_WAIT_MS
      const fallbackAfter = Date.now() + 300
      const scrollWhenLaidOut = () => {
        const primary = document.getElementById(anchor)
        if (primary && primary.getBoundingClientRect().height > 0) {
          primary.scrollIntoView({ block: 'center', behavior: 'smooth' })
          applyHighlight(primary)
          return
        }
        if (fallbackAnchor && Date.now() >= fallbackAfter) {
          const fallback = document.getElementById(fallbackAnchor)
          if (fallback && fallback.getBoundingClientRect().height > 0) {
            fallback.scrollIntoView({ block: 'center', behavior: 'smooth' })
            applyHighlight(fallback)
            return
          }
        }
        if (Date.now() < deadline) {
          scrollTimerRef.current = window.setTimeout(scrollWhenLaidOut, ANCHOR_POLL_MS)
        }
      }
      scrollTimerRef.current = window.setTimeout(scrollWhenLaidOut, ANCHOR_POLL_MS)
    },
    [selectTab, applyHighlight],
  )

  const clearSearch = useCallback(() => {
    setSearchQuery('')
    setModifiedOnlyToggle(false)
  }, [])

  const handleSelectResult = useCallback(
    (entry: SettingCatalogEntry) => {
      clearSearch()
      navigateToRequest({
        tabId: entry.tabId,
        anchor: entry.anchor,
        fallbackAnchor: entry.fallbackAnchor,
      })
    },
    [clearSearch, navigateToRequest],
  )

  // another part of the window (e.g. the control bar's menu) asked for a page
  useEffect(() => {
    const unsubscribe = subscribeSettingsPage((request) => {
      clearSearch()
      navigateToRequest(request)
    })
    return () => {
      window.clearTimeout(scrollTimerRef.current)
      window.clearTimeout(highlightTimerRef.current)
      if (highlightedElRef.current) {
        delete highlightedElRef.current.dataset.settingsHighlight
        highlightedElRef.current = null
      }
      unsubscribe()
    }
  }, [clearSearch, navigateToRequest])

  return (
    <TabStripFrame ref={frameRef}>
      <SettingsSearchBar
        query={searchQuery}
        onQueryChange={setSearchQuery}
        modifiedOnly={parsedQuery.modifiedOnly}
        onToggleModifiedOnly={() => setModifiedOnlyToggle((prev) => !prev)}
        modifiedCount={modifiedCount}
        isSearching={isSearching}
        onClear={clearSearch}
      />
      {isSearching && (
        <SettingsSearchResults
          results={searchResults}
          keyword={parsedQuery.keyword}
          modifiedOnly={parsedQuery.modifiedOnly}
          onSelect={handleSelectResult}
          onClear={clearSearch}
        />
      )}
      <TabsHost $hidden={isSearching}>
        <SettingsTabs
          ref={tabsRef}
          selectedTabId={activeTab}
          id="settings-view-tabs"
          vertical={rail}
          className="settings-view-tabs"
          onChange={(id) => selectTab(Number(id))}
        >
          {map(TABS, (tab) => {
            const Component = loadedTabs.has(tab.id) ? loadedTabCache.get(tab.id) : undefined
            // `_tab` context: a locale may give a shorter tab label (falls back to the plain key)
            const label = t(tab.title, { context: 'tab' })
            return (
              <Tab
                key={tab.id}
                id={tab.id}
                aria-label={label}
                icon={
                  <Tooltip
                    disabled={density !== 'icon'}
                    position={rail ? Position.RIGHT : Position.BOTTOM}
                    content={label}
                    hoverOpenDelay={200}
                  >
                    <FontAwesome name={tab.icon} />
                  </Tooltip>
                }
                title={<span className="poi-settings-tab-label">{label}</span>}
                className="poi-settings-tab"
                panel={Component ? <Component /> : undefined}
              />
            )
          })}
        </SettingsTabs>
      </TabsHost>
    </TabStripFrame>
  )
}

export const reactClass = SettingsComponent
