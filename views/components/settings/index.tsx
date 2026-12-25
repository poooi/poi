import type { Config } from 'lib/config'

import { Button, Callout, Classes, Intent, Position, Tabs, Tab, Tooltip } from '@blueprintjs/core'
import { map } from 'lodash'
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import FontAwesome from 'react-fontawesome'
import { useTranslation } from 'react-i18next'
import { useSelector } from 'react-redux'
import { styled } from 'styled-components'
import { useFitDensity, useTabIndicatorSync } from 'views/components/etc/use-tab-strip'

import { ABOUT_TAB_ID, ABOUT_TAB_TITLE } from './about/schema'
import { ADVANCED_TAB_ID, ADVANCED_TAB_TITLE } from './advanced/schema'
import { loadDefaultConfigBaseline } from './defaults'
import { DISPLAY_TAB_ID, DISPLAY_TAB_TITLE } from './display/schema'
import { GAMING_TAB_ID, GAMING_TAB_TITLE } from './gaming/schema'
import { GENERAL_TAB_ID, GENERAL_TAB_TITLE } from './main/schema'
import { type SettingsBlockerNotice, requestPluginPanel, subscribeSettingsPage } from './navigation'
import { NETWORK_TAB_ID, NETWORK_TAB_TITLE } from './network/schema'
import { PLUGINS_TAB_ID, PLUGINS_TAB_TITLE } from './plugin/schema'
import { getSettingsSchema } from './schema'
import { type SettingsSearchHit, querySettings, resolveEntryDestination } from './search'
import { SettingsSearchControls, SettingsSearchResults } from './settings-search'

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
    id: GENERAL_TAB_ID,
    title: GENERAL_TAB_TITLE,
    icon: 'wrench',
    load: () => require('./main').PoiConfig,
  },
  {
    id: GAMING_TAB_ID,
    title: GAMING_TAB_TITLE,
    icon: 'gamepad',
    load: () => require('./gaming').GamingConfig,
  },
  {
    id: DISPLAY_TAB_ID,
    title: DISPLAY_TAB_TITLE,
    icon: 'television',
    load: () => require('./display').DisplayConfig,
  },
  {
    id: NETWORK_TAB_ID,
    title: NETWORK_TAB_TITLE,
    icon: 'link',
    load: () => require('./network').NetworkConfig,
  },
  {
    id: PLUGINS_TAB_ID,
    title: PLUGINS_TAB_TITLE,
    icon: 'puzzle-piece',
    load: () => require('./plugin').PluginConfig,
  },
  {
    id: ADVANCED_TAB_ID,
    title: ADVANCED_TAB_TITLE,
    icon: 'sliders',
    load: () => require('./advanced').AdvancedSettings,
  },
  {
    id: ABOUT_TAB_ID,
    title: ABOUT_TAB_TITLE,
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

const WIDE_MIN_WIDTH = 720
const RAIL_MAX_HEIGHT = 560
// how long a settings-page request waits for its anchor to be laid out, and how often it looks
const ANCHOR_WAIT_MS = 3000
const ANCHOR_POLL_MS = 50
const HIGHLIGHT_MS = 2000

const ShellFrame = styled.div<{ $split: boolean }>`
  display: flex;
  flex-direction: ${({ $split }) => ($split ? 'row' : 'column')};
  height: 100%;
  min-height: 0;
  min-width: 0;
`

const TopSearchArea = styled.div`
  flex: none;
  padding: 6px 4px 4px;
  border-bottom: 1px solid rgb(128 128 128 / 0.2);
`

const Sidebar = styled.aside<{ $wide: boolean }>`
  display: flex;
  flex-direction: column;
  flex: none;
  width: ${({ $wide }) => ($wide ? '264px' : '168px')};
  min-height: 0;
  padding: 6px 8px 6px 2px;
  gap: 6px;
  border-right: 1px solid rgb(128 128 128 / 0.2);
`

const SidebarNav = styled.nav`
  display: flex;
  flex-direction: column;
  gap: 2px;
  overflow-y: auto;
  min-height: 0;
`

const SidebarNavItem = styled.button<{ $active: boolean }>`
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  height: 30px;
  padding: 0 10px;
  border: 0;
  border-radius: 3px;
  text-align: left;
  cursor: pointer;
  color: ${({ $active }) => ($active ? 'var(--bp-intent-primary-rest, #2d72d2)' : 'inherit')};
  background: ${({ $active }) => ($active ? 'rgb(45 114 210 / 0.14)' : 'transparent')};
  box-shadow: ${({ $active }) =>
    $active ? 'inset 2px 0 0 var(--bp-intent-primary-rest, #2d72d2)' : 'none'};

  &:hover {
    background: ${({ $active }) => ($active ? 'rgb(45 114 210 / 0.2)' : 'rgb(128 128 128 / 0.12)')};
  }

  .poi-settings-tab-label {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
`

const BodySplit = styled.div`
  display: flex;
  flex-direction: row;
  flex: 1;
  min-height: 0;
  min-width: 0;
`

const ResultsColumn = styled.aside`
  display: flex;
  flex-direction: column;
  flex: none;
  width: 264px;
  min-height: 0;
  padding: 6px 8px 6px 4px;
  border-right: 1px solid rgb(128 128 128 / 0.2);
`

const ContentPane = styled.div`
  position: relative;
  display: flex;
  flex-direction: column;
  flex: 1;
  min-width: 0;
  min-height: 0;
`

const ReturnStrip = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex: none;
  padding: 4px 6px;
  border-bottom: 1px solid rgb(128 128 128 / 0.2);
  background: rgb(45 114 210 / 0.08);
`

const NarrowResultsPane = styled.div`
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  padding: 4px 4px 0;
`

const BlockerBanner = styled(Callout)`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex: none;
  margin: 6px 4px 0;
  padding: 6px 10px;
  font-size: 12px;

  .poi-blocker-banner-text {
    flex: 1;
    min-width: 0;
  }
`

const TabsMount = styled.div<{ $hidden: boolean; $hideList: boolean }>`
  flex: 1;
  min-height: 0;
  min-width: 0;
  ${({ $hidden }) =>
    $hidden
      ? `
    position: absolute;
    inset: 0;
    pointer-events: none;
    content-visibility: hidden;
    visibility: hidden;
    overflow: hidden;
  `
      : ''}

  ${({ $hideList }) =>
    $hideList
      ? `
    .bp6-tab-list {
      display: none;
    }
    .bp6-tab-panel {
      padding-left: 10px;
    }
  `
      : ''}
`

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
`

const isEditableTarget = (target: EventTarget | null): boolean => {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable
}

/**
 * Measures the settings frame itself (not the window), because a split tab area
 * or the overlay panel can be narrow inside a wide window.
 */
const useFrameLayout = (frameRef: React.RefObject<HTMLDivElement | null>) => {
  const [layout, setLayout] = useState({ wide: false, rail: false })

  useLayoutEffect(() => {
    const frame = frameRef.current
    if (!frame) return
    const measure = () => {
      const { clientWidth, clientHeight } = frame
      if (clientWidth === 0 || clientHeight === 0) return
      const wide = clientWidth >= WIDE_MIN_WIDTH
      const rail = wide && clientHeight <= RAIL_MAX_HEIGHT
      setLayout((prev) => (prev.wide === wide && prev.rail === rail ? prev : { wide, rail }))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(frame)
    return () => observer.disconnect()
  }, [frameRef])

  return layout
}

export interface SettingsComponentProps {
  /** Injectable for tests/stories verifying baseline failure behavior. */
  loadBaseline?: () => Config | null
}

const SettingsComponent = ({
  loadBaseline = loadDefaultConfigBaseline,
}: SettingsComponentProps) => {
  const { t, i18n } = useTranslation(['setting'])
  const currentConfig = useSelector((state: { config: Config }) => state.config)
  const [activeTab, setActiveTab] = useState(GENERAL_TAB_ID)
  // Subpages are loaded on first visit outside React render (styled-components'
  // dev check calls React.useState() when module-level styled.* definitions run).
  // Loaded tabs stay in `loadedTabs` forever so switching back keeps their state.
  const [loadedTabs, setLoadedTabs] = useState<ReadonlySet<number>>(
    () => new Set(loadedTabCache.keys()),
  )
  const [query, setQuery] = useState('')
  const [modifiedOnly, setModifiedOnly] = useState(false)
  const [narrowResultsOpen, setNarrowResultsOpen] = useState(false)
  const [cursor, setCursor] = useState(0)
  const [baselineState, setBaselineState] = useState<{
    loaded: boolean
    defaults: Config | null
  }>({ loaded: false, defaults: null })
  const [blockerNotice, setBlockerNotice] = useState<SettingsBlockerNotice | null>(null)
  const frameRef = useRef<HTMLDivElement>(null)
  const tabsRef = useRef<Tabs | null>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const scrollTimerRef = useRef(0)
  const highlightTimerRef = useRef(0)

  const { wide, rail } = useFrameLayout(frameRef)
  const isFiltering = query.trim() !== '' || modifiedOnly
  const masterDetail = wide && isFiltering
  const showTopResultsSplit = !rail && masterDetail
  const hideTabList = rail || masterDetail
  const showNarrowResults = !wide && isFiltering && narrowResultsOpen
  const showReturnStrip = !wide && isFiltering && !narrowResultsOpen

  const density = useFitDensity(
    frameRef,
    '.bp6-tab-list',
    DENSITIES,
    i18n.language,
    !hideTabList && !showNarrowResults,
  )
  useTabIndicatorSync(tabsRef, frameRef, `${i18n.language}:${hideTabList}:${showNarrowResults}`)

  const schema = useMemo(() => getSettingsSchema(process.platform), [])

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

  const ensureBaseline = useCallback(() => {
    setBaselineState((prev) => {
      if (prev.loaded && prev.defaults !== null) return prev
      const defaults = loadBaseline()
      return { loaded: true, defaults }
    })
  }, [loadBaseline])

  const translate = useCallback(
    (key: string, options?: { context?: string }): string =>
      options?.context ? t(key, { context: options.context }) : t(key),
    [t],
  )

  const searchResult = useMemo(
    () =>
      querySettings({
        tabs: schema,
        query,
        modifiedOnly,
        current: currentConfig,
        defaults: baselineState.loaded ? baselineState.defaults : null,
        translate,
      }),
    [schema, query, modifiedOnly, currentConfig, baselineState, translate],
  )

  const activeBlockerNotice = useMemo(() => {
    if (!blockerNotice) return null
    const dest = resolveEntryDestination(schema, blockerNotice.requestedId, currentConfig)
    return dest?.isBlocked ? blockerNotice : null
  }, [blockerNotice, schema, currentConfig])

  const selectTab = useCallback((id: number, clearNotice = false) => {
    setActiveTab(id)
    if (clearNotice) setBlockerNotice(null)
  }, [])

  const focusAnchor = useCallback((anchor: string, openPanel?: 'plugin-options') => {
    if (openPanel === 'plugin-options') {
      requestPluginPanel('options')
    }
    window.clearTimeout(scrollTimerRef.current)
    window.clearTimeout(highlightTimerRef.current)
    const deadline = Date.now() + ANCHOR_WAIT_MS

    const scrollWhenLaidOut = () => {
      const target = document.getElementById(anchor)
      if (target && target.getBoundingClientRect().height > 0) {
        target.scrollIntoView({ block: 'center', behavior: 'smooth' })
        target.classList.remove('poi-setting-highlight')
        // Force reflow so picking the same anchor twice replays the highlight pulse.
        void target.offsetWidth
        target.classList.add('poi-setting-highlight')
        highlightTimerRef.current = window.setTimeout(() => {
          target.classList.remove('poi-setting-highlight')
        }, HIGHLIGHT_MS)
      } else if (Date.now() < deadline) {
        scrollTimerRef.current = window.setTimeout(scrollWhenLaidOut, ANCHOR_POLL_MS)
      }
    }
    scrollTimerRef.current = window.setTimeout(scrollWhenLaidOut, ANCHOR_POLL_MS)
  }, [])

  // another part of the window (e.g. the control bar's menu) asked for a page
  useEffect(() => {
    const unsubscribe = subscribeSettingsPage((request) => {
      setNarrowResultsOpen(false)
      setBlockerNotice(request.blockerNotice ?? null)
      selectTab(request.tabId)
      if (request.anchor) {
        focusAnchor(request.anchor, request.openPanel)
      }
    })
    return () => {
      window.clearTimeout(scrollTimerRef.current)
      window.clearTimeout(highlightTimerRef.current)
      unsubscribe()
    }
  }, [focusAnchor, selectTab])

  const handleQueryChange = (value: string) => {
    if (value.trim() !== '') {
      ensureBaseline()
      setNarrowResultsOpen(true)
    } else if (!modifiedOnly) {
      setNarrowResultsOpen(false)
    }
    setQuery(value)
    setCursor(0)
  }

  const handleToggleModifiedOnly = () => {
    ensureBaseline()
    const next = !modifiedOnly
    setModifiedOnly(next)
    setCursor(0)
    if (next || query.trim() !== '') {
      setNarrowResultsOpen(true)
    } else {
      setNarrowResultsOpen(false)
    }
  }

  const handleClearSearch = () => {
    setQuery('')
    setModifiedOnly(false)
    setNarrowResultsOpen(false)
    setCursor(0)
    setBlockerNotice(null)
    searchInputRef.current?.focus()
  }

  const handleSelectHit = (hit: SettingsSearchHit) => {
    const dest = resolveEntryDestination(schema, hit.id, currentConfig)
    if (!dest) return

    setNarrowResultsOpen(false)
    if (dest.isBlocked) {
      const requestedLabel = dest.entry.qualifier
        ? `${translate(dest.entry.qualifier)} · ${translate(dest.entry.label)}`
        : translate(dest.entry.label)
      setBlockerNotice({
        requestedId: dest.entry.id,
        requestedLabel,
        blockerId: dest.targetEntry.id,
        blockerLabel: translate(dest.targetEntry.label),
      })
    } else {
      setBlockerNotice(null)
    }
    selectTab(dest.tabId)
    focusAnchor(dest.anchor, dest.openPanel)
  }

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return
    if (e.key === 'Escape') {
      e.preventDefault()
      if (showNarrowResults) {
        setNarrowResultsOpen(false)
      } else if (isFiltering) {
        handleClearSearch()
      }
      return
    }
    const hits = searchResult.hits
    if (hits.length === 0) return
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const delta = e.key === 'ArrowDown' ? 1 : -1
      setCursor((prev) => (prev + hits.length + delta) % hits.length)
      return
    }
    if (e.key === 'Enter') {
      e.preventDefault()
      const target = hits[cursor] ?? hits[0]
      if (target) handleSelectHit(target)
    }
  }

  const handleFrameKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !isEditableTarget(e.target)) {
      e.preventDefault()
      searchInputRef.current?.focus()
      searchInputRef.current?.select()
    }
  }

  const clampedCursor =
    searchResult.hits.length === 0 ? 0 : Math.min(cursor, searchResult.hits.length - 1)

  const searchControlsProps = {
    inputRef: searchInputRef,
    query,
    modifiedOnly,
    modifiedCount: searchResult.modifiedCount,
    baselineUnavailable: baselineState.loaded && searchResult.baselineUnavailable,
    baselineRequested: baselineState.loaded,
    onQueryChange: handleQueryChange,
    onToggleModifiedOnly: handleToggleModifiedOnly,
    onKeyDown: handleSearchKeyDown,
    onClear: handleClearSearch,
  }

  const resultsElement = (
    <SettingsSearchResults
      hits={searchResult.hits}
      query={query}
      modifiedOnly={modifiedOnly}
      baselineUnavailable={baselineState.loaded && searchResult.baselineUnavailable}
      cursor={clampedCursor}
      onCursorChange={setCursor}
      onSelect={handleSelectHit}
      onClear={handleClearSearch}
    />
  )

  const contentPane = (
    <ContentPane>
      {showReturnStrip && (
        <ReturnStrip className="poi-settings-return-strip">
          <Button
            size="small"
            variant="minimal"
            icon="arrow-left"
            onClick={() => setNarrowResultsOpen(true)}
          >
            {t('Back to results')}
            {!(baselineState.loaded && searchResult.baselineUnavailable && modifiedOnly) && (
              <span className={Classes.TEXT_MUTED}>
                {` (${t('settings-search-count', { count: searchResult.hits.length })})`}
              </span>
            )}
          </Button>
          <Button size="small" variant="minimal" onClick={handleClearSearch}>
            {t('Clear search')}
          </Button>
        </ReturnStrip>
      )}

      {showNarrowResults && <NarrowResultsPane>{resultsElement}</NarrowResultsPane>}

      {!showNarrowResults && activeBlockerNotice && (
        <BlockerBanner
          intent={Intent.PRIMARY}
          icon="info-sign"
          compact
          className="poi-settings-blocker-banner"
        >
          <span className="poi-blocker-banner-text">
            {t('settings-search-blocker-banner', {
              setting: activeBlockerNotice.requestedLabel,
              blocker: activeBlockerNotice.blockerLabel,
            })}
          </span>
          <Button
            variant="minimal"
            size="small"
            icon="cross"
            aria-label={t('Clear search')}
            onClick={() => setBlockerNotice(null)}
          />
        </BlockerBanner>
      )}

      <TabsMount $hidden={showNarrowResults} $hideList={hideTabList}>
        <SettingsTabs
          ref={tabsRef}
          selectedTabId={activeTab}
          id="settings-view-tabs"
          className="settings-view-tabs"
          onChange={(id) => selectTab(Number(id), true)}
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
                    position={Position.BOTTOM}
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
      </TabsMount>
    </ContentPane>
  )

  return (
    <ShellFrame ref={frameRef} $split={rail} onKeyDown={handleFrameKeyDown}>
      {rail ? (
        <>
          <Sidebar $wide={masterDetail}>
            <SettingsSearchControls {...searchControlsProps} stacked />
            {masterDetail ? (
              resultsElement
            ) : (
              <SidebarNav aria-label={t('Settings')}>
                {map(TABS, (tab) => {
                  const label = t(tab.title, { context: 'tab' })
                  return (
                    <SidebarNavItem
                      key={tab.id}
                      type="button"
                      aria-pressed={activeTab === tab.id}
                      $active={activeTab === tab.id}
                      onClick={() => selectTab(tab.id, true)}
                    >
                      <FontAwesome name={tab.icon} fixedWidth />
                      <span className="poi-settings-tab-label">{label}</span>
                    </SidebarNavItem>
                  )
                })}
              </SidebarNav>
            )}
          </Sidebar>
          {contentPane}
        </>
      ) : (
        <>
          <TopSearchArea>
            <SettingsSearchControls {...searchControlsProps} />
          </TopSearchArea>
          <BodySplit>
            {showTopResultsSplit && <ResultsColumn>{resultsElement}</ResultsColumn>}
            {contentPane}
          </BodySplit>
        </>
      )}
    </ShellFrame>
  )
}

export const reactClass = SettingsComponent
