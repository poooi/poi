import { Position, Tabs, Tab, Tooltip } from '@blueprintjs/core'
import { map } from 'lodash'
import React, { useLayoutEffect, useMemo, useRef, useState } from 'react'
import FontAwesome from 'react-fontawesome'
import { useTranslation } from 'react-i18next'
import { styled } from 'styled-components'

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
    id: 0,
    title: 'General',
    icon: 'wrench',
    load: () => require('./main').PoiConfig,
  },
  {
    id: 4,
    title: 'Gaming',
    icon: 'gamepad',
    load: () => require('./gaming').GamingConfig,
  },
  {
    id: 1,
    title: 'Display',
    icon: 'television',
    load: () => require('./display').DisplayConfig,
  },
  {
    id: 2,
    title: 'Network',
    icon: 'link',
    load: () => require('./network').NetworkConfig,
  },
  {
    id: 3,
    title: 'Plugins',
    icon: 'puzzle-piece',
    load: () => require('./plugin').PluginConfig,
  },
  {
    id: 5,
    title: 'Advanced',
    icon: 'sliders',
    load: () => require('./advanced').AdvancedSettings,
  },
  {
    id: -1,
    title: 'About',
    icon: 'question-circle',
    load: () => require('./about').About,
  },
]

/**
 * How much of each tab the strip can show. Labels vary a lot by language (Japanese ones are
 * roughly twice as wide as English), so the strip measures itself and steps down until it fits:
 * icon beside label, then label under icon in smaller type, then icons alone with tooltips.
 * Every level keeps all tabs the same size, so selecting a tab never shifts the strip.
 */
type Density = 'inline' | 'stacked' | 'icon'
const DENSITIES: readonly Density[] = ['inline', 'stacked', 'icon']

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

const TabStripFrame = styled.div`
  height: 100%;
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

/** Picks the roomiest density whose tab strip fits the current width. */
const useTabDensity = (
  frameRef: React.RefObject<HTMLDivElement | null>,
  labelsKey: string,
  rail: boolean,
) => {
  const [density, setDensity] = useState<Density>('inline')

  useLayoutEffect(() => {
    const list = frameRef.current?.querySelector<HTMLElement>('.bp6-tab-list')
    if (!list) return

    if (rail) {
      // the rail lists tabs top to bottom, so every label fits beside its icon
      list.dataset.density = 'inline'
      return
    }

    const measure = () => {
      // A hidden pane (content-visibility, display: none) reports no width; keep the last pick.
      if (list.clientWidth === 0) return
      let fitting: Density = 'icon'
      for (const level of DENSITIES) {
        list.dataset.density = level
        if (list.scrollWidth <= list.clientWidth) {
          fitting = level
          break
        }
      }
      list.dataset.density = fitting
      setDensity(fitting)
    }

    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(list)
    return () => observer.disconnect()
  }, [frameRef, labelsKey, rail])

  return rail ? 'inline' : density
}

const SettingsComponent = () => {
  const { t, i18n } = useTranslation(['setting'])
  const [activeTab, setActiveTab] = useState(0)
  // Subpages are loaded on first visit. `require` is cached by Node, so a tab
  // loaded once keeps its component (and state) when the user switches back.
  const [visited, setVisited] = useState<ReadonlySet<number>>(() => new Set([0]))
  const frameRef = useRef<HTMLDivElement>(null)
  const rail = useSideRail(frameRef)
  const density = useTabDensity(frameRef, i18n.language, rail)

  const panels = useMemo(() => {
    const loaded = new Map<number, React.ComponentType>()
    for (const tab of TABS) {
      if (visited.has(tab.id)) loaded.set(tab.id, tab.load())
    }
    return loaded
  }, [visited])

  const selectTab = (id: number) => {
    setActiveTab(id)
    setVisited((prev) => {
      if (prev.has(id)) return prev
      const next = new Set(prev)
      next.add(id)
      return next
    })
  }

  return (
    <TabStripFrame ref={frameRef}>
      <SettingsTabs
        selectedTabId={activeTab}
        id="settings-view-tabs"
        vertical={rail}
        className="settings-view-tabs"
        onChange={(id) => selectTab(Number(id))}
      >
        {map(TABS, (tab) => {
          const Component = panels.get(tab.id)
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
    </TabStripFrame>
  )
}

export const reactClass = SettingsComponent
