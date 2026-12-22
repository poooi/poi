import {
  Button,
  Card,
  Collapse,
  InputGroup,
  Intent,
  Menu,
  MenuDivider,
  MenuItem,
  Popover,
  Spinner,
  Tag,
} from '@blueprintjs/core'
import { shell } from 'electron'
import { join } from 'path'
import React, { type ReactNode, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { styled } from 'styled-components'
import { PLUGIN_PATH } from 'views/env'

import { subscribeSettingsAnchor } from '../navigation'
import { PLUGIN_OPTION_ANCHORS } from '../settings-catalog'
import { PLUGIN_FILTERS, type PluginFilter } from './plugin-filter'

const Bar = styled.div`
  display: flex;
  gap: 6px;
  align-items: center;

  .plugin-filter-input {
    flex: 1;
    min-width: 0;
  }

  /* Blueprint rounds search inputs into pills; keep the 4px corners of the buttons beside it */
  .plugin-filter-input input[type='search'] {
    border-radius: 4px;
  }

  /* below a wide panel the buttons keep only their icons, so the filter box keeps its room */
  @container settings-page (max-width: 639px) {
    .plugin-toolbar-label {
      display: none;
    }
  }
`

/** The add or options panel, opened under the toolbar at the page's full width. */
const Panel = styled(Card)`
  margin-top: 8px;
  padding: 4px 16px 12px;
`

const PanelHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 30px;

  h4 {
    margin: 0;
    font-size: 13px;
  }
`

const Chips = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 8px;
`

const ChipCount = styled.span`
  margin-inline-start: 4px;
  font-size: 11px;
  font-weight: 600;
  opacity: 0.75;
`

const CHIP_LABELS: Record<PluginFilter, string> = {
  all: 'plugin-filter-all',
  enabled: 'plugin-filter-enabled',
  disabled: 'plugin-filter-disabled',
  updates: 'plugin-filter-updates',
  problems: 'plugin-filter-problems',
}

interface Props {
  query: string
  onQueryChange: (query: string) => void
  filter: PluginFilter
  onFilterChange: (filter: PluginFilter) => void
  counts: Record<PluginFilter, number>
  /** installed plugins shown with the current query and chip */
  shown: number
  checking: boolean
  checkDisabled: boolean
  onCheckUpdate: () => void
  onRepair: () => void
  /** the install-from-npm form, opened from the Add plugin button */
  addPanel: ReactNode
  /** the plugin options, opened from the Options button */
  optionsPanel: ReactNode
}

/**
 * Filter box and the page's actions: add a plugin, check updates, plugin options and tools, with
 * status chips below. Adding and options open in a panel right under the toolbar, at the page's
 * width, so a long plugin list never pushes them out of reach and a narrow panel never clips them.
 */
export const PluginToolbar = ({
  query,
  onQueryChange,
  filter,
  onFilterChange,
  counts,
  shown,
  checking,
  checkDisabled,
  onCheckUpdate,
  onRepair,
  addPanel,
  optionsPanel,
}: Props) => {
  const { t } = useTranslation('setting')
  const [openPanel, setOpenPanel] = useState<'add' | 'options' | null>(null)
  const togglePanel = (panel: 'add' | 'options') =>
    setOpenPanel((current) => (current === panel ? null : panel))

  useEffect(
    () =>
      subscribeSettingsAnchor((anchor) => {
        if (PLUGIN_OPTION_ANCHORS.has(anchor)) {
          setOpenPanel('options')
        }
      }),
    [],
  )
  const filtering = query.trim() !== '' || filter !== 'all'

  const tools = (
    <Menu>
      <MenuItem
        icon="folder-open"
        text={t('Open plugin folder')}
        onClick={() => void shell.openPath(join(PLUGIN_PATH, 'node_modules'))}
      />
      <MenuItem
        icon="share"
        text={t('Search for plugins')}
        onClick={() => void shell.openExternal('https://www.npmjs.com/search?q=poi-plugin')}
      />
      <MenuDivider />
      <MenuItem icon="wrench" text={t('plugin-repair-ellipsis')} onClick={onRepair} />
    </Menu>
  )

  return (
    <div className="plugin-toolbar">
      <Bar>
        <InputGroup
          className="plugin-filter-input"
          type="search"
          leftIcon="search"
          value={query}
          onValueChange={onQueryChange}
          placeholder={t('plugin-filter-placeholder')}
          aria-label={t('plugin-filter-placeholder')}
          rightElement={
            <Tag minimal className="plugin-filter-count">
              {filtering ? t('plugin-filter-count', { shown, total: counts.all }) : counts.all}
            </Tag>
          }
        />
        <Button
          icon="plus"
          intent={Intent.PRIMARY}
          variant="outlined"
          active={openPanel === 'add'}
          aria-expanded={openPanel === 'add'}
          aria-controls="plugin-add-panel"
          aria-label={t('plugin-add')}
          onClick={() => togglePanel('add')}
          className="plugin-add"
        >
          <span className="plugin-toolbar-label">{t('plugin-add')}</span>
        </Button>
        <Button
          icon={checking ? <Spinner size={14} /> : 'refresh'}
          disabled={checkDisabled}
          onClick={onCheckUpdate}
          aria-label={t('Check Update')}
          className="plugin-check-update"
        >
          <span className="plugin-toolbar-label">{t('Check Update')}</span>
        </Button>
        <Button
          icon="cog"
          active={openPanel === 'options'}
          aria-expanded={openPanel === 'options'}
          aria-controls="plugin-options-panel"
          aria-label={t('Plugin options')}
          onClick={() => togglePanel('options')}
          className="plugin-options"
        >
          <span className="plugin-toolbar-label">{t('plugin-options-short')}</span>
        </Button>
        <Popover content={tools} placement="bottom-end">
          <Button icon="more" aria-label={t('plugin-tools')} className="plugin-tools" />
        </Popover>
      </Bar>
      <Collapse isOpen={openPanel === 'add'}>
        <Panel id="plugin-add-panel" className="plugin-add-panel">
          <PanelHeader>
            <h4>{t('plugin-add')}</h4>
            <Button
              variant="minimal"
              size="small"
              icon="cross"
              aria-label={t('plugin-close-panel')}
              onClick={() => setOpenPanel(null)}
            />
          </PanelHeader>
          {addPanel}
        </Panel>
      </Collapse>
      <Collapse isOpen={openPanel === 'options'}>
        <Panel id="plugin-options-panel" className="plugin-options-panel">
          <PanelHeader>
            <h4>{t('Plugin options')}</h4>
            <Button
              variant="minimal"
              size="small"
              icon="cross"
              aria-label={t('plugin-close-panel')}
              onClick={() => setOpenPanel(null)}
            />
          </PanelHeader>
          {optionsPanel}
        </Panel>
      </Collapse>
      <Chips role="group" aria-label={t('plugin-filter-show')}>
        {PLUGIN_FILTERS.map((id) => {
          const active = filter === id
          return (
            <Button
              key={id}
              size="small"
              variant={active ? 'solid' : 'outlined'}
              intent={active ? Intent.PRIMARY : undefined}
              aria-pressed={active}
              onClick={() => onFilterChange(id)}
              className={`plugin-filter-${id}`}
            >
              {t(CHIP_LABELS[id])}
              <ChipCount>{counts[id]}</ChipCount>
            </Button>
          )
        })}
      </Chips>
    </div>
  )
}
