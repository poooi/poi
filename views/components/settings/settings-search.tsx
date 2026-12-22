import { Button, Card, Classes, InputGroup, Intent, Tag } from '@blueprintjs/core'
import React from 'react'
import { useTranslation } from 'react-i18next'
import { styled } from 'styled-components'

import type { SettingSearchResult } from './search-filter'
import type { SettingCatalogEntry } from './settings-catalog'

import { Highlight } from './plugin/highlight'
import { formatSettingValue } from './search-filter'

const SearchToolbar = styled.div`
  flex: none;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  padding: 4px 2px 6px;

  .settings-search-input {
    flex: 1 1 160px;
    min-width: 0;
  }

  .settings-search-input input[type='search'] {
    border-radius: 4px;
  }
`

const ModifiedToggle = styled(Button)`
  flex: none;
  white-space: nowrap;
`

const ModifiedCount = styled.span`
  margin-inline-start: 4px;
  font-size: 11px;
  font-weight: 600;
  opacity: 0.8;
`

const ResultsScroller = styled.div`
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 4px 2px 8px;
`

const ResultsSummary = styled.div.attrs({ className: Classes.TEXT_MUTED })`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin: 0 2px 6px;
  font-size: 11px;
`

const ResultsCard = styled(Card)`
  padding: 0;
  overflow: hidden;
`

const ResultButton = styled.button`
  display: flex;
  flex-direction: column;
  gap: 3px;
  width: 100%;
  padding: 8px 12px;
  border: 0;
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;

  & + & {
    border-top: 1px solid rgb(128 128 128 / 0.2);
  }

  &:hover,
  &:focus-visible {
    background: rgb(128 128 128 / 0.14);
    outline: none;
  }
`

const ResultHeader = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 4px 8px;
`

const ResultTitle = styled.span`
  font-weight: 600;
  min-width: 0;
  overflow-wrap: anywhere;
`

const ResultPath = styled.span.attrs({ className: Classes.TEXT_MUTED })`
  font-size: 11px;
  white-space: nowrap;
`

const ResultDescription = styled.div.attrs({ className: Classes.TEXT_MUTED })`
  font-size: 12px;
  line-height: 1.35;
`

const ResultMeta = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-top: 2px;
`

const ConfigKeyCode = styled.code.attrs({ className: Classes.TEXT_MUTED })`
  padding: 1px 5px;
  border-radius: 3px;
  background: rgb(128 128 128 / 0.16);
  color: inherit;
  font-size: 11px;
  overflow-wrap: anywhere;
`

const EmptyResults = styled(Card)`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 20px 16px;
  text-align: center;
`

interface SettingsSearchBarProps {
  query: string
  onQueryChange: (query: string) => void
  modifiedOnly: boolean
  onToggleModifiedOnly: () => void
  modifiedCount: number
  isSearching: boolean
  onClear: () => void
}

export const SettingsSearchBar = ({
  query,
  onQueryChange,
  modifiedOnly,
  onToggleModifiedOnly,
  modifiedCount,
  isSearching,
  onClear,
}: SettingsSearchBarProps) => {
  const { t } = useTranslation('setting')

  return (
    <SearchToolbar className="settings-search-toolbar">
      <InputGroup
        className="settings-search-input"
        type="search"
        leftIcon="search"
        value={query}
        onValueChange={onQueryChange}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && isSearching) {
            e.preventDefault()
            onClear()
          }
        }}
        placeholder={t('settings-search-placeholder')}
        aria-label={t('settings-search-placeholder')}
        rightElement={
          query ? (
            <Button
              variant="minimal"
              icon="cross"
              aria-label={t('settings-search-clear')}
              onClick={() => onQueryChange('')}
            />
          ) : undefined
        }
      />
      <ModifiedToggle
        className="settings-modified-toggle"
        size="small"
        icon="filter"
        variant={modifiedOnly ? 'solid' : 'outlined'}
        intent={modifiedOnly ? Intent.PRIMARY : Intent.NONE}
        aria-pressed={modifiedOnly}
        onClick={onToggleModifiedOnly}
      >
        {t('settings-modified-only')}
        {modifiedCount > 0 && <ModifiedCount>{modifiedCount}</ModifiedCount>}
      </ModifiedToggle>
    </SearchToolbar>
  )
}

interface SettingsSearchResultsProps {
  results: readonly SettingSearchResult[]
  keyword: string
  modifiedOnly: boolean
  onSelect: (entry: SettingCatalogEntry) => void
  onClear: () => void
}

export const SettingsSearchResults = ({
  results,
  keyword,
  modifiedOnly,
  onSelect,
  onClear,
}: SettingsSearchResultsProps) => {
  const { t } = useTranslation('setting')

  return (
    <ResultsScroller className="settings-search-results">
      <ResultsSummary>
        <span>{t('settings-search-results-count', { count: results.length })}</span>
        <Button size="small" variant="minimal" onClick={onClear}>
          {t('settings-search-clear')}
        </Button>
      </ResultsSummary>
      {results.length === 0 ? (
        <EmptyResults className="settings-search-empty">
          <div>
            {modifiedOnly && !keyword ? t('settings-modified-empty') : t('settings-search-empty')}
          </div>
          <Button size="small" onClick={onClear}>
            {t('settings-search-clear')}
          </Button>
        </EmptyResults>
      ) : (
        <ResultsCard>
          {results.map((item) => (
            <ResultButton
              key={item.entry.configName}
              type="button"
              className="settings-search-result-item"
              onClick={() => onSelect(item.entry)}
            >
              <ResultHeader>
                <ResultTitle>
                  <Highlight text={item.label} query={keyword} />
                </ResultTitle>
                <ResultPath>
                  <Highlight text={`${item.tabTitle} › ${item.section}`} query={keyword} />
                </ResultPath>
              </ResultHeader>
              {item.description && (
                <ResultDescription>
                  <Highlight text={item.description} query={keyword} />
                </ResultDescription>
              )}
              <ResultMeta>
                <ConfigKeyCode>
                  <Highlight text={item.entry.configName} query={keyword} />
                </ConfigKeyCode>
                {item.modified && (
                  <Tag minimal intent={Intent.PRIMARY} className="settings-search-diff-tag">
                    {t('settings-value-diff', {
                      current: formatSettingValue(item.currentValue, item.entry.sensitive),
                      defaultValue: formatSettingValue(item.defaultValue, item.entry.sensitive),
                    })}
                  </Tag>
                )}
              </ResultMeta>
            </ResultButton>
          ))}
        </ResultsCard>
      )}
    </ResultsScroller>
  )
}
