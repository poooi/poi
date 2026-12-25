import { Button, Callout, Classes, Icon, InputGroup, Intent, Tag } from '@blueprintjs/core'
import React, { useEffect, useRef, useState } from 'react'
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
    height: 28px;
    border-radius: 5px;
  }
`

const ModifiedToggle = styled(Button)<{ $stacked: boolean }>`
  flex: none;
  min-height: 28px;
  border-radius: 5px;
  justify-content: ${({ $stacked }) => ($stacked ? 'flex-start' : 'center')};
  white-space: nowrap;

  .bp6-button-text {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    ${({ $stacked }) => ($stacked ? 'flex: 1;' : '')}
  }
`

const CountTag = styled(Tag)<{ $pushEnd?: boolean; $hasCount?: boolean; $solid?: boolean }>`
  margin-inline-start: ${({ $pushEnd }) => ($pushEnd ? 'auto' : '2px')};
  min-width: 18px;
  padding: 0 5px;
  font-size: 11px;
  font-weight: 600;
  text-align: center;
  opacity: ${({ $hasCount, $solid }) => ($hasCount || $solid ? 1 : 0.6)};
  ${({ $hasCount, $solid }) =>
    $hasCount && !$solid
      ? `
    background: rgb(45 114 210 / 0.2);
    color: var(--bp-intent-primary-rest, #4c90f0);
  `
      : ''}
`

const ResultsContainer = styled.div`
  display: flex;
  flex-direction: column;
  flex: 1;
  gap: 3px;
  min-height: 0;
  min-width: 0;
  overflow-y: auto;
  padding: 4px 4px 8px 0;
  scrollbar-width: thin;
`

const ResultsMeta = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 22px;
  padding: 0 4px 4px 8px;
  font-size: 11px;
`

const GroupHeading = styled.div.attrs({ className: Classes.TEXT_MUTED })<{ $first?: boolean }>`
  padding: ${({ $first }) => ($first ? '2px 10px 4px' : '10px 10px 4px')};
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  opacity: 0.75;
`

const KbdHint = styled.kbd`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  margin-inline-end: 6px;
  padding: 0 5px;
  height: 18px;
  border: 1px solid rgb(128 128 128 / 0.3);
  border-radius: 3px;
  font-family: inherit;
  font-size: 11px;
  line-height: 1;
  color: inherit;
  opacity: 0.6;
  pointer-events: none;
`

const ResultChevron = styled(Icon)<{ $active: boolean }>`
  flex: none;
  opacity: ${({ $active }) => ($active ? 0.85 : 0.35)};
  transition: opacity 120ms ease;
`

const ResultItem = styled.button<{ $selected: boolean; $kbFocused: boolean }>`
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 3px;
  width: 100%;
  padding: 8px 10px;
  border: 1px solid ${({ $selected }) => ($selected ? 'rgb(45 114 210 / 0.45)' : 'transparent')};
  border-radius: 6px;
  text-align: left;
  cursor: pointer;
  color: inherit;
  background: ${({ $selected }) => ($selected ? 'rgb(45 114 210 / 0.18)' : 'transparent')};
  box-shadow: ${({ $kbFocused }) =>
    $kbFocused ? 'inset 0 0 0 1.5px rgb(72 175 240 / 0.75)' : 'none'};
  transition:
    background-color 120ms ease,
    border-color 120ms ease,
    box-shadow 120ms ease;

  &:hover {
    background: ${({ $selected }) =>
      $selected ? 'rgb(45 114 210 / 0.22)' : 'rgb(128 128 128 / 0.12)'};
  }

  &:hover ${ResultChevron} {
    opacity: 0.85;
  }
`

const ResultLine = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
`

const ResultLabel = styled.span`
  min-width: 0;
  font-size: 13px;
  font-weight: 500;
  line-height: 1.3;
  overflow-wrap: anywhere;
`

const ResultLineSpacer = styled.span`
  flex: 1;
  min-width: 0;
`

const QualifierTag = styled.span`
  flex: none;
  padding: 1px 5px;
  border-radius: 3px;
  font-size: 10px;
  font-weight: 600;
  line-height: 1.3;
  letter-spacing: 0.02em;
  background: rgb(128 128 128 / 0.18);
  color: inherit;
  opacity: 0.85;
`

const ResultPath = styled.div.attrs({ className: Classes.TEXT_MUTED })`
  font-size: 11px;
  line-height: 1.35;
  opacity: 0.85;
  overflow-wrap: anywhere;
`

const BlockerLine = styled.div`
  display: flex;
  align-items: center;
  gap: 4px;
  margin-top: 1px;
  font-size: 11px;
  line-height: 1.3;
  color: color-mix(in srgb, var(--bp-intent-warning-rest, #d9822b) 80%, currentcolor);
`

const ModifiedDot = styled.span`
  flex: none;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--bp-intent-primary-rest, #2d72d2);
`

const HighlightMark = styled.mark`
  padding: 0 1px;
  background: rgb(72 175 240 / 0.24);
  color: inherit;
  border-radius: 2px;
`

const EmptyState = styled.div.attrs({ className: Classes.TEXT_MUTED })`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 28px 12px;
  text-align: center;
  font-size: 12px;
`

const NoticeCallout = styled(Callout)`
  margin: 4px 0 6px;
  border-radius: 6px;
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
  onInputFocus?: () => void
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
  onInputFocus,
  onKeyDown,
  onClear,
}: SettingsSearchControlsProps) => {
  const { t } = useTranslation('setting')
  const [focused, setFocused] = useState(false)
  const showCount = baselineRequested && !baselineUnavailable && modifiedCount !== null

  let rightElement: React.JSX.Element | undefined
  if (query) {
    rightElement = (
      <Button
        variant="minimal"
        size="small"
        icon="cross"
        aria-label={t('Clear search')}
        onClick={onClear}
      />
    )
  } else if (!focused) {
    rightElement = <KbdHint aria-hidden="true">/</KbdHint>
  }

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
        onFocus={() => {
          setFocused(true)
          onInputFocus?.()
        }}
        onBlur={() => setFocused(false)}
        onKeyDown={onKeyDown}
        rightElement={rightElement}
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
          <CountTag
            $pushEnd={stacked}
            $hasCount={modifiedCount > 0}
            $solid={modifiedOnly}
            minimal
            round
            className="poi-settings-modified-count"
          >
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
  selectedEntryId: string | null
  cursor: number
  keyboardActive: boolean
  onSelect: (hit: SettingsSearchHit, shouldFocusControl?: boolean) => void
  onClear: () => void
}

export const SettingsSearchResults = ({
  hits,
  query,
  modifiedOnly,
  baselineUnavailable,
  selectedEntryId,
  cursor,
  keyboardActive,
  onSelect,
  onClear,
}: SettingsSearchResultsProps) => {
  const { t } = useTranslation('setting')
  const activeRef = useRef<HTMLButtonElement | null>(null)

  useEffect(() => {
    if (keyboardActive) {
      activeRef.current?.scrollIntoView({ block: 'nearest' })
    }
  }, [cursor, keyboardActive])

  const hasQuery = query.trim() !== ''
  const groupByTab = modifiedOnly && !hasQuery
  const showUnavailable = baselineUnavailable && modifiedOnly
  const showInlineClear = modifiedOnly && !hasQuery
  const showAllDefaultState = modifiedOnly && !hasQuery && hits.length === 0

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
          {showInlineClear && (
            <Button variant="minimal" size="small" onClick={onClear}>
              {t('Clear search')}
            </Button>
          )}
        </ResultsMeta>
      )}
      {showUnavailable ? null : hits.length === 0 ? (
        <EmptyState>
          {showAllDefaultState ? (
            <Icon icon="tick-circle" size={20} intent={Intent.SUCCESS} />
          ) : (
            <Icon icon="search" size={20} />
          )}
          <div>{modifiedOnly ? t('No modified settings') : t('No matching settings')}</div>
          <Button size="small" variant="minimal" intent={Intent.PRIMARY} onClick={onClear}>
            {t('Clear search')}
          </Button>
        </EmptyState>
      ) : (
        hits.map((hit, index) => {
          const isSelected = hit.id === selectedEntryId
          const isKbFocused = keyboardActive && index === cursor
          const showGroup = groupByTab && (index === 0 || hits[index - 1].tabId !== hit.tabId)
          return (
            <React.Fragment key={hit.id}>
              {showGroup && <GroupHeading $first={index === 0}>{hit.tabTitle}</GroupHeading>}
              <ResultItem
                ref={isKbFocused ? activeRef : undefined}
                type="button"
                role="option"
                aria-selected={isSelected || isKbFocused}
                data-entry-id={hit.id}
                $selected={isSelected}
                $kbFocused={isKbFocused}
                onClick={() => onSelect(hit, false)}
              >
                <ResultLine>
                  <ResultLabel>{highlightText(hit.label, query)}</ResultLabel>
                  {hit.qualifier && <QualifierTag>{hit.qualifier}</QualifierTag>}
                  <ResultLineSpacer />
                  {!modifiedOnly && hit.modified === true && (
                    <ModifiedDot
                      title={t('settings-search-modified-badge')}
                      aria-label={t('settings-search-modified-badge')}
                    />
                  )}
                  <ResultChevron
                    icon="chevron-right"
                    size={12}
                    $active={isSelected || isKbFocused}
                  />
                </ResultLine>
                <ResultPath>
                  {!groupByTab && `${hit.tabTitle} › `}
                  {hit.sectionTitle}
                </ResultPath>
                {hit.blockerLabel && (
                  <BlockerLine>
                    <Icon icon="lock" size={10} />
                    <span>{t('settings-search-requires', { blocker: hit.blockerLabel })}</span>
                  </BlockerLine>
                )}
              </ResultItem>
            </React.Fragment>
          )
        })
      )}
    </ResultsContainer>
  )
}
