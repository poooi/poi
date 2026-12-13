import type { ReactElement, ReactNode } from 'react'

import { Button, Classes, Intent } from '@blueprintjs/core'
import React from 'react'
import { css, styled } from 'styled-components'

// The fleet / land-base switch, styled after Blueprint's SegmentedControl (a recessed
// track, the selected option raised) without using it: SegmentedControl options are
// plain strings, and each fleet needs its own state color and the land-base option a
// tooltip. Fleet state is a dot instead of the button's intent, so the selection reads
// as the raised option rather than as one more color.
export const FleetSwitchBar = styled.div<{ $isMini?: boolean }>`
  display: flex;
  gap: 2px;
  margin: 5px 5px 1px;
  padding: 2px;
  border-radius: 6px;
  background-color: rgb(0 0 0 / 0.06);

  .${Classes.DARK} & {
    background-color: rgb(0 0 0 / 0.25);
  }

  .${Classes.BUTTON} {
    flex: 1 1 0;
    min-width: 0;
    overflow: hidden;
    white-space: nowrap;
    box-shadow: none;
    ${({ $isMini }) =>
      $isMini &&
      css`
        min-height: 20px;
        height: 20px;
        padding-top: 0;
        padding-bottom: 0;
      `}
  }

  /* long fleet names: shrink and truncate the label, never the state dot */
  .${Classes.BUTTON} > * {
    flex-shrink: 0;
  }

  .${Classes.BUTTON} > .${Classes.BUTTON_TEXT} {
    flex-shrink: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .${Classes.BUTTON}.${Classes.MINIMAL} {
    color: ${({ theme }) => theme.GRAY1};
  }

  .${Classes.DARK} & .${Classes.BUTTON}.${Classes.MINIMAL} {
    color: ${({ theme }) => theme.GRAY4};
  }

  /* the theme makes plain buttons translucent with !important; keep the raised option solid */
  .${Classes.BUTTON}:not(.${Classes.MINIMAL}) {
    background-color: ${({ theme }) => theme.WHITE} !important;
    box-shadow: 0 1px 2px rgb(0 0 0 / 0.2);
  }

  .${Classes.DARK} & .${Classes.BUTTON}:not(.${Classes.MINIMAL}) {
    background-color: ${({ theme }) => theme.DARK_GRAY5} !important;
  }
`

const dotColor = (intent: Intent) =>
  intent === Intent.NONE ? 'var(--bp-intent-default-rest)' : `var(--bp-intent-${intent}-rest)`

export const FleetStateDot = styled.span.attrs<{ $intent: Intent }>(({ $intent }) => ({
  style: { backgroundColor: dotColor($intent) },
}))`
  flex: none;
  width: 8px;
  height: 8px;
  border-radius: 50%;
`

interface FleetSwitchButtonProps {
  intent: Intent
  active: boolean
  disabled?: boolean
  onClick: () => void
  icon?: ReactElement
  title?: string
  children?: ReactNode
}

export const FleetSwitchButton = ({
  intent,
  active,
  disabled,
  onClick,
  icon,
  title,
  children,
}: FleetSwitchButtonProps) => (
  <Button
    variant={active ? 'solid' : 'minimal'}
    active={active}
    disabled={disabled}
    data-intent={intent}
    title={title}
    onClick={onClick}
    icon={icon ?? <FleetStateDot $intent={intent} className="fleet-state-dot" />}
  >
    {children}
  </Button>
)
