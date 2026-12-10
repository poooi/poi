import {
  Button,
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
import React from 'react'
import { useTranslation } from 'react-i18next'
import { styled } from 'styled-components'
import { PLUGIN_PATH } from 'views/env'

import { PLUGIN_FILTERS, type PluginFilter } from './plugin-filter'

const Bar = styled.div`
  display: flex;
  gap: 6px;
  align-items: center;

  .plugin-filter-input {
    flex: 1;
    min-width: 0;
  }

  /* at the narrowest panels "Check updates" keeps only its icon */
  @container settings-page (max-width: 479px) {
    .plugin-toolbar-label {
      display: none;
    }
  }
`

const Chips = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 8px;

  .bp6-button {
    border-radius: 12px;
  }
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
}

/** Filter box, update check and plugin tools, with status chips below. */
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
}: Props) => {
  const { t } = useTranslation('setting')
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
            <Tag minimal round className="plugin-filter-count">
              {filtering ? t('plugin-filter-count', { shown, total: counts.all }) : counts.all}
            </Tag>
          }
        />
        <Button
          icon={checking ? <Spinner size={14} /> : 'refresh'}
          disabled={checkDisabled}
          onClick={onCheckUpdate}
          aria-label={t('Check Update')}
          className="plugin-check-update"
        >
          <span className="plugin-toolbar-label">{t('Check Update')}</span>
        </Button>
        <Popover content={tools} placement="bottom-end">
          <Button icon="more" aria-label={t('plugin-tools')} className="plugin-tools" />
        </Popover>
      </Bar>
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
