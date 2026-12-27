import { Button, Classes, Icon, InputGroup, Intent } from '@blueprintjs/core'
import React, { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { styled } from 'styled-components'

import type { SettingsSearchHit } from './search'

const ControlsRow = styled.div`
  display: flex;
  align-items: center;
  min-width: 0;

  .poi-settings-search-input {
    flex: 1;
    min-width: 0;
  }

  .poi-settings-search-input input[type='search'] {
    border-radius: 4px;
  }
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
  onQueryChange: (value: string) => void
  onInputFocus?: () => void
  onInputClick?: () => void
  onKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => void
  onClear: () => void
}

export const SettingsSearchControls = ({
  inputRef,
  query,
  onQueryChange,
  onInputFocus,
  onInputClick,
  onKeyDown,
  onClear,
}: SettingsSearchControlsProps) => {
  const { t } = useTranslation('setting')

  const rightElement = query ? (
    <Button variant="minimal" icon="cross" aria-label={t('Clear search')} onClick={onClear} />
  ) : undefined

  return (
    <ControlsRow>
      <InputGroup
        className="poi-settings-search-input"
        inputRef={(el) => {
          inputRef.current = el
        }}
        type="search"
        leftIcon="search"
        value={query}
        placeholder={t('Search settings')}
        aria-label={t('Search settings')}
        onChange={(e) => onQueryChange(e.currentTarget.value)}
        onFocus={onInputFocus}
        onClick={onInputClick}
        onKeyDown={onKeyDown}
        rightElement={rightElement}
      />
    </ControlsRow>
  )
}

export interface SettingsSearchResultsProps {
  hits: readonly SettingsSearchHit[]
  query: string
  selectedEntryId: string | null
  cursor: number
  keyboardActive: boolean
  onSelect: (hit: SettingsSearchHit, shouldFocusControl?: boolean) => void
  onClear: () => void
}

export const SettingsSearchResults = ({
  hits,
  query,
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

  return (
    <ResultsContainer className="poi-settings-search-results" role="listbox">
      <ResultsMeta>
        <span className={Classes.TEXT_MUTED}>
          {t('settings-search-count', { count: hits.length })}
        </span>
      </ResultsMeta>
      {hits.length === 0 ? (
        <EmptyState>
          <Icon icon="search" size={20} />
          <div>{t('No matching settings')}</div>
          <Button size="small" variant="minimal" intent={Intent.PRIMARY} onClick={onClear}>
            {t('Clear search')}
          </Button>
        </EmptyState>
      ) : (
        hits.map((hit, index) => {
          const isSelected = hit.id === selectedEntryId
          const isKbFocused = keyboardActive && index === cursor
          return (
            <ResultItem
              key={hit.id}
              ref={isKbFocused ? activeRef : undefined}
              type="button"
              role="option"
              aria-selected={keyboardActive ? isKbFocused : isSelected}
              data-entry-id={hit.id}
              $selected={isSelected}
              $kbFocused={isKbFocused}
              onClick={() => onSelect(hit, false)}
            >
              <ResultLine>
                <ResultLabel>{highlightText(hit.label, query)}</ResultLabel>
                {hit.qualifier && <QualifierTag>{hit.qualifier}</QualifierTag>}
                <ResultLineSpacer />
                <ResultChevron icon="chevron-right" size={12} $active={isSelected || isKbFocused} />
              </ResultLine>
              <ResultPath>{`${hit.tabTitle} › ${hit.sectionTitle}`}</ResultPath>
              {hit.blockerLabel && (
                <BlockerLine>
                  <Icon icon="lock" size={10} />
                  <span>{t('settings-search-requires', { blocker: hit.blockerLabel })}</span>
                </BlockerLine>
              )}
            </ResultItem>
          )
        })
      )}
    </ResultsContainer>
  )
}
