import { Tabs, Tab, Tooltip, Position } from '@blueprintjs/core'
import { map } from 'lodash'
import React, { useMemo, useState } from 'react'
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
    title: 'Common',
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
    id: -1,
    title: 'About',
    icon: 'question-circle',
    load: () => require('./about').About,
  },
]

const SettingsTabs = styled(Tabs as React.ComponentType<React.ComponentProps<typeof Tabs>>)`
  height: 100%;

  .bp6-tab-list {
    justify-content: space-between;
  }

  .bp6-tab {
    flex: 1 0 30px;
    text-align: center;
    justify-content: center;
    display: flex;
    gap: 8px;

    &[aria-selected='true'] {
      flex: 4 0 120px;
    }
  }

  .bp6-tab-panel {
    margin: 0;
    height: calc(100% - 30px);
    overflow-y: scroll;
    padding: 1px 2px;
  }
`

const SettingsComponent = () => {
  const { t } = useTranslation(['setting'])
  const [activeTab, setActiveTab] = useState(0)
  // Subpages are loaded on first visit. `require` is cached by Node, so a tab
  // loaded once keeps its component (and state) when the user switches back.
  const [visited, setVisited] = useState<ReadonlySet<number>>(() => new Set([0]))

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
    <SettingsTabs
      selectedTabId={activeTab}
      id="settings-view-tabs"
      className="settings-view-tabs"
      onChange={(id) => selectTab(Number(id))}
    >
      {map(TABS, (tab) => {
        const Component = panels.get(tab.id)
        return (
          <Tab
            key={tab.id}
            id={tab.id}
            icon={
              <Tooltip
                disabled={tab.id === activeTab}
                position={Position.BOTTOM}
                content={t(tab.title)}
                hoverOpenDelay={200}
              >
                <FontAwesome name={tab.icon} />
              </Tooltip>
            }
            title={tab.id === activeTab ? t(tab.title) : ''}
            className="poi-settings-tab"
            panel={Component ? <Component /> : undefined}
          />
        )
      })}
    </SettingsTabs>
  )
}

export const reactClass = SettingsComponent
