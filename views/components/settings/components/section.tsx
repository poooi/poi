/**
 * section is a group of settings on certain subject
 */
import type { ReactNode } from 'react'

import { Card, Classes } from '@blueprintjs/core'
import React, { forwardRef } from 'react'
import { styled } from 'styled-components'

import { useIsAnchorModified, useSettingAnchor } from './anchor-context'

interface SectionProps {
  id?: string
  title?: ReactNode
  /** Controls at the end of the caption line, such as a group-wide action. */
  actions?: ReactNode
  children: ReactNode
  className?: string
}

const SectionHeader = styled.div`
  display: flex;
  gap: 8px;
  align-items: center;
  min-height: 24px;
  margin: 0 2px 4px;
`

/** A small caption above the card instead of a heading inside it, so a group costs one line. */
const SectionTitle = styled.h3.attrs({ className: Classes.TEXT_MUTED })`
  margin: 0 2px 4px;
  font-size: 11px;
  font-weight: 600;
  line-height: 16px;
  letter-spacing: 0.06em;
  text-transform: uppercase;
`

const HeaderTitle = styled(SectionTitle)`
  flex: 1;
  margin: 0;
`

const SectionBody = styled(Card)<{ $modified?: boolean }>`
  position: relative;
  padding: 4px 16px;

  ${({ $modified }) =>
    $modified
      ? `
    &::before {
      content: '';
      position: absolute;
      left: 0;
      top: 8px;
      bottom: 8px;
      width: 2px;
      border-radius: 1px;
      background: rgb(45 114 210 / 0.75);
      pointer-events: none;
    }
  `
      : ''}

  /* every block in a card gets a setting row's vertical padding, so a card holding a search
     bar or a contributor list lines up with one holding rows */
  > * {
    padding-block: 8px;
  }

  .bp6-form-group {
    margin: 0;
  }

  /* a trailing paragraph (plugin descriptions, credits) would add its margin to the padding */
  p:last-child {
    margin-bottom: 0;
  }
`

const SectionFrame = styled.section`
  margin: 0 0 12px;

  /* keep a group in one piece when a wide page flows into two columns */
  break-inside: avoid;

  &.poi-setting-highlight > ${SectionBody} {
    animation: poi-section-pulse 1.8s ease-out;
  }

  @keyframes poi-section-pulse {
    0% {
      background-color: rgb(45 114 210 / 0.16);
      box-shadow:
        inset 3px 0 0 var(--bp-intent-primary-rest, #2d72d2),
        inset 0 0 0 1px rgb(45 114 210 / 0.45);
    }

    70% {
      background-color: rgb(45 114 210 / 0.08);
      box-shadow:
        inset 3px 0 0 rgb(45 114 210 / 0.6),
        inset 0 0 0 1px rgb(45 114 210 / 0.22);
    }

    100% {
      box-shadow:
        inset 3px 0 0 transparent,
        inset 0 0 0 1px transparent;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    &.poi-setting-highlight > ${SectionBody} {
      animation: none;
      background-color: rgb(45 114 210 / 0.14);
      box-shadow:
        inset 3px 0 0 var(--bp-intent-primary-rest, #2d72d2),
        inset 0 0 0 1px rgb(45 114 210 / 0.45);
    }
  }
`

export const Section = forwardRef<HTMLElement, SectionProps>(
  ({ id, title, actions, children, className }, ref) => {
    const anchor = useSettingAnchor(id)
    const isModified = useIsAnchorModified(anchor)
    return (
      <SectionFrame ref={ref} id={anchor} data-setting-anchor={anchor} className={className}>
        {actions ? (
          <SectionHeader>
            <HeaderTitle>{title}</HeaderTitle>
            {actions}
          </SectionHeader>
        ) : (
          title && <SectionTitle>{title}</SectionTitle>
        )}
        <SectionBody $modified={isModified} data-section-body="true">
          {children}
        </SectionBody>
      </SectionFrame>
    )
  },
)
Section.displayName = 'Section'

/* no side inset: cards line up with the edges of the tab strip and its indicator */
const PageFrame = styled.div`
  container: settings-page / inline-size;
  padding-top: 8px;
`

const PageFlow = styled.div<{ $columns: boolean }>`
  /* a wide, short panel (vertical layout) reads better as two columns of groups, which also
     keeps a switch from ending up a screen away from its label */
  @container settings-page (min-width: 900px) {
    columns: ${({ $columns }) => ($columns ? 2 : 'auto')};
    column-gap: 12px;
  }

  /* anything that is not a group (banners, callouts) spans both columns */
  > :not(section) {
    column-span: all;
  }
`

interface SettingsPageProps {
  children: ReactNode
  /** flow groups into two columns when the panel is wide enough */
  columns?: boolean
}

/**
 * Root of a settings tab. Groups fill the panel's width, and the controls below react to this
 * element's width (container queries), not the window's: the panel can be narrow inside a wide
 * window.
 */
export const SettingsPage = ({ children, columns = true }: SettingsPageProps) => (
  <PageFrame>
    <PageFlow $columns={columns}>{children}</PageFlow>
  </PageFrame>
)

export const Wrapper = styled.div`
  display: flex;
  flex-wrap: wrap;
  width: 100%;
  align-items: center;

  .bp3-switch {
    margin-right: 2em;
  }

  .bp3-form-content {
    flex: 1;
  }

  .bp3-numeric-input {
    display: inline-flex;
  }

  .bp3-numeric-input .bp3-input-group {
    width: 5em;
  }

  .bp3-callout {
    font-size: 12px;
  }
`

export const FillAvailable = styled(Wrapper)`
  > .bp3-form-group {
    width: 100%;
  }
`

export const HalfWrapper = styled(Wrapper)`
  width: 50%;
`
