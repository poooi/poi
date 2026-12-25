import { Button, Callout, Classes, Icon, InputGroup, Intent, Tag } from '@blueprintjs/core'
import React, { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { styled } from 'styled-components'

import type { SettingsSearchHit } from './search'

const ControlsRow = styled.div<{ $stacked: boolean }>`
  display: flex;
  flex-direction: ${({ $stacked }) => ($stacked ? 'column' : 'row')};
  align-items: ${({ $stacked }) => ($stacked ? 'stretch' : 'center')};
  gap: 6px;
  min-width: 0;

  .poi-settings-search-input {
    flex: 1;
    min-width: 0;
  }

  .poi-settings-search-input input[type='search'] {
    border-radius: 4px;
  }
`

const ModifiedToggle = styled(Button)<{ $stacked: boolean }>`
  flex: none;
  justify-content: ${({ $stacked }) => ($stacked ? 'flex-start' : 'center')};
  white-space: nowrap;

  .bp6-button-text {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    ${({ $stacked }) => ($stacked ? 'flex: 1;' : '')}
  }
`

const CountTag = styled(Tag)<{ $pushEnd?: boolean }>`
  margin-inline-start: ${({ $pushEnd }) => ($pushEnd ? 'auto' : '2px')};
  font-size: 11px;
  font-weight: 600;
`

const ResultsContainer = styled.div`
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  min-width: 0;
  overflow-y: auto;
  padding: 2px 4px 8px 0;
  scrollbar-width: thin;
`

const ResultsMeta = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 2px 4px 6px 8px;
  font-size: 11px;
`

const GroupHeading = styled.div.attrs({ className: Classes.TEXT_MUTED })`
  padding: 8px 8px 3px;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
`

const ResultItem = styled.button<{ $active: boolean }>`
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 2px;
  width: 100%;
  padding: 7px 8px;
  border: 0;
  border-radius: 4px;
  text-align: left;
  cursor: pointer;
  color: inherit;
  background: ${({ $active }) => ($active ? 'rgb(45 114 210 / 0.22)' : 'transparent')};
  outline: ${({ $active }) => ($active ? '1px solid rgb(45 114 210 / 0.45)' : 'none')};
  outline-offset: -1px;

  &:hover {
    background: ${({ $active }) =>
      $active ? 'rgb(45 114 210 / 0.26)' : 'rgb(128 128 128 / 0.14)'};
  }
`

const ResultLine = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
`

const ResultLabel = styled.span`
  flex: 1;
  min-width: 0;
  font-size: 13px;
  font-weight: 500;
  line-height: 1.3;
  overflow-wrap: anywhere;
`

const ResultPath = styled.div.attrs({ className: Classes.TEXT_MUTED })`
  font-size: 11px;
  line-height: 1.35;
  overflow-wrap: anywhere;
`

const BlockerHint = styled.span`
  color: var(--bp-intent-warning-rest, #d9822b);
`

const ModifiedDot = styled.span`
  flex: none;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--bp-intent-primary-rest, #2d72d2);
`

const HighlightMark = styled.mark`
  padding: 0;
  background: rgb(45 114 210 / 0.3);
  color: inherit;
  border-radius: 2px;
`

const EmptyState = styled.div.attrs({ className: Classes.TEXT_MUTED })`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 24px 12px;
  text-align: center;
  font-size: 12px;
`

const NoticeCallout = styled(Callout)`
  margin: 4px 0 8px;
  font-size: 12px;
`

const highlightText = (text: string, query: string): React.ReactNode => {
  const tokens = query
    .trim()
    .split(/\s+/)
    .filter((token) => token.length > 0)
  if (tokens.length === 0) return text

  const escaped = tokens.map((token) => token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  const pattern = new RegExp(`(${escaped.join('|')})`, 'ig')
  const parts = text.split(pattern)
  if (parts.length <= 1) return text

  return parts.map((part, index) => {
    const isMatch = index % 2 === 1
    return isMatch ? (
      <HighlightMark key={index}>{part}</HighlightMark>
    ) : (
      <React.Fragment key={index}>{part}</React.Fragment>
    )
  })
}

export interface SettingsSearchControlsProps {
  inputRef: React.MutableRefObject<HTMLInputElement | null>
  query: string
  modifiedOnly: boolean
  modifiedCount: number | null
  baselineUnavailable: boolean
  baselineRequested: boolean
  stacked?: boolean
  onQueryChange: (value: string) => void
  onToggleModifiedOnly: () => void
  onKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => void
  onClear: () => void
}

export const SettingsSearchControls = ({
  inputRef,
  query,
  modifiedOnly,
  modifiedCount,
  baselineUnavailable,
  baselineRequested,
  stacked = false,
  onQueryChange,
  onToggleModifiedOnly,
  onKeyDown,
  onClear,
}: SettingsSearchControlsProps) => {
  const { t } = useTranslation('setting')
  const showCount = baselineRequested && !baselineUnavailable && modifiedCount !== null

  return (
    <ControlsRow $stacked={stacked}>
      <InputGroup
        className="poi-settings-search-input"
        inputRef={(el) => {
          inputRef.current = el
        }}
        type="search"
        size="small"
        leftIcon="search"
        value={query}
        placeholder={t('Search settings')}
        aria-label={t('Search settings')}
        onChange={(e) => onQueryChange(e.currentTarget.value)}
        onKeyDown={onKeyDown}
        rightElement={
          query ? (
            <Button
              variant="minimal"
              size="small"
              icon="cross"
              aria-label={t('Clear search')}
              onClick={onClear}
            />
          ) : undefined
        }
      />
      <ModifiedToggle
        $stacked={stacked}
        size="small"
        icon="filter"
        variant={modifiedOnly ? 'solid' : 'outlined'}
        intent={modifiedOnly ? Intent.PRIMARY : Intent.NONE}
        aria-pressed={modifiedOnly}
        onClick={onToggleModifiedOnly}
        className="poi-settings-modified-toggle"
      >
        <span>{t('Modified only')}</span>
        {showCount && (
          <CountTag $pushEnd={stacked} minimal round className="poi-settings-modified-count">
            {modifiedCount}
          </CountTag>
        )}
      </ModifiedToggle>
    </ControlsRow>
  )
}

export interface SettingsSearchResultsProps {
  hits: readonly SettingsSearchHit[]
  query: string
  modifiedOnly: boolean
  baselineUnavailable: boolean
  cursor: number
  onCursorChange: (index: number) => void
  onSelect: (hit: SettingsSearchHit) => void
  onClear: () => void
}

export const SettingsSearchResults = ({
  hits,
  query,
  modifiedOnly,
  baselineUnavailable,
  cursor,
  onCursorChange,
  onSelect,
  onClear,
}: SettingsSearchResultsProps) => {
  const { t } = useTranslation('setting')
  const activeRef = useRef<HTMLButtonElement | null>(null)

  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: 'nearest' })
  }, [cursor])

  const groupByTab = modifiedOnly && query.trim() === ''
  const showUnavailable = baselineUnavailable && modifiedOnly

  return (
    <ResultsContainer className="poi-settings-search-results" role="listbox">
      {baselineUnavailable && (
        <NoticeCallout intent={Intent.WARNING} icon="warning-sign" compact>
          {t('settings-search-baseline-unavailable')}
        </NoticeCallout>
      )}
      {!showUnavailable && (
        <ResultsMeta>
          <span className={Classes.TEXT_MUTED}>
            {t('settings-search-count', { count: hits.length })}
          </span>
          {(query || modifiedOnly) && (
            <Button variant="minimal" size="small" onClick={onClear}>
              {t('Clear search')}
            </Button>
          )}
        </ResultsMeta>
      )}
      {showUnavailable ? null : hits.length === 0 ? (
        <EmptyState>
          <Icon icon="search" size={20} />
          <div>{modifiedOnly ? t('No modified settings') : t('No matching settings')}</div>
          <Button size="small" variant="outlined" onClick={onClear}>
            {t('Clear search')}
          </Button>
        </EmptyState>
      ) : (
        hits.map((hit, index) => {
          const isActive = index === cursor
          const showGroup = groupByTab && (index === 0 || hits[index - 1].tabId !== hit.tabId)
          return (
            <React.Fragment key={hit.id}>
              {showGroup && <GroupHeading>{hit.tabTitle}</GroupHeading>}
              <ResultItem
                ref={isActive ? activeRef : undefined}
                type="button"
                role="option"
                aria-selected={isActive}
                data-entry-id={hit.id}
                $active={isActive}
                onMouseEnter={() => onCursorChange(index)}
                onClick={() => onSelect(hit)}
              >
                <ResultLine>
                  <ResultLabel>{highlightText(hit.label, query)}</ResultLabel>
                  {hit.modified === true && (
                    <ModifiedDot
                      title={t('settings-search-modified-badge')}
                      aria-label={t('settings-search-modified-badge')}
                    />
                  )}
                  <Icon icon="chevron-right" size={12} className={Classes.TEXT_MUTED} />
                </ResultLine>
                <ResultPath>
                  {!groupByTab && `${hit.tabTitle} · `}
                  {hit.sectionTitle}
                  {hit.qualifier && ` · ${hit.qualifier}`}
                  {hit.blockerLabel && (
                    <>
                      {' · '}
                      <BlockerHint>
                        {t('settings-search-requires', { blocker: hit.blockerLabel })}
                      </BlockerHint>
                    </>
                  )}
                </ResultPath>
              </ResultItem>
            </React.Fragment>
          )
        })
      )}
    </ResultsContainer>
  )
}
