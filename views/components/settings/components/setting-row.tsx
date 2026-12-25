/**
 * Layout primitives for settings pages: one row per setting, label (and optional description)
 * on the left, control on the right. Rows inside a Section are separated by a hairline, and a
 * row that depends on the one above it is indented with `indent`.
 */
import type { ReactNode } from 'react'

import { Alignment, Button, Classes, Intent, Tag } from '@blueprintjs/core'
import React from 'react'
import { useTranslation } from 'react-i18next'
import { styled } from 'styled-components'

import { useIsAnchorModified, useSettingAnchor } from './anchor-context'
import { SwitchConfig } from './switch'

interface RowFrameProps {
  $indent?: boolean
  $stacked?: boolean
  $modified?: boolean
}

const RowFrame = styled.div<RowFrameProps>`
  position: relative;
  display: grid;
  grid-template-columns: ${({ $stacked }) => ($stacked ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) auto')};
  align-items: center;
  gap: 8px 16px;
  padding: 8px 8px 8px ${({ $indent }) => ($indent ? '32px' : '8px')};
  margin-inline: -8px;
  min-height: 30px;
  border-radius: 5px;

  ${({ $modified }) =>
    $modified
      ? `
    &::before {
      content: '';
      position: absolute;
      left: 0;
      top: 6px;
      bottom: 6px;
      width: 2px;
      border-radius: 1px;
      background: rgb(45 114 210 / 0.75);
      pointer-events: none;
    }
  `
      : ''}

  & + & {
    border-top: 1px solid rgb(128 128 128 / 0.2);
  }

  /* a switch row's label spans the row and the indicator sits at its end */
  .bp6-control.bp6-switch {
    margin: 0;
  }

  &.poi-setting-highlight {
    animation: poi-setting-pulse 1.8s ease-out;
  }

  @keyframes poi-setting-pulse {
    0% {
      background-color: rgb(45 114 210 / 0.22);
      box-shadow:
        inset 3px 0 0 var(--bp-intent-primary-rest, #2d72d2),
        inset 0 0 0 1px rgb(45 114 210 / 0.45);
    }

    70% {
      background-color: rgb(45 114 210 / 0.1);
      box-shadow:
        inset 3px 0 0 rgb(45 114 210 / 0.6),
        inset 0 0 0 1px rgb(45 114 210 / 0.22);
    }

    100% {
      background-color: transparent;
      box-shadow:
        inset 3px 0 0 transparent,
        inset 0 0 0 1px transparent;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    &.poi-setting-highlight {
      animation: none;
      background-color: rgb(45 114 210 / 0.18);
      box-shadow:
        inset 3px 0 0 var(--bp-intent-primary-rest, #2d72d2),
        inset 0 0 0 1px rgb(45 114 210 / 0.45);
    }
  }
`

const RowText = styled.div`
  min-width: 0;
`

const RowLabel = styled.label`
  display: block;
`

export const RowDescription = styled.div.attrs({ className: Classes.TEXT_MUTED })`
  font-size: 12px;
  line-height: 1.4;
  margin-top: 2px;
`

const RowControl = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  min-width: 0;
`

const StackedControl = styled(RowControl)`
  justify-content: flex-start;
`

interface SettingRowProps {
  /** optional anchor id for settings search / deep linking */
  id?: string
  /** omit for a row that only explains its control */
  label?: ReactNode
  description?: ReactNode
  /** id of the control the label names, so clicking the label focuses it */
  labelFor?: string
  /** a setting that only applies when the row above it is on */
  indent?: boolean
  /** put the control under the label instead of beside it, for wide controls */
  stacked?: boolean
  children: ReactNode
  className?: string
}

export const SettingRow = ({
  id,
  label,
  description,
  labelFor,
  indent,
  stacked,
  children,
  className,
}: SettingRowProps) => {
  const anchor = useSettingAnchor(id)
  const isModified = useIsAnchorModified(anchor)
  const Control = stacked ? StackedControl : RowControl
  return (
    <RowFrame
      id={anchor}
      data-setting-anchor={anchor}
      $indent={indent}
      $stacked={stacked}
      $modified={isModified}
      className={className}
    >
      <RowText>
        {label !== undefined &&
          (labelFor ? <RowLabel htmlFor={labelFor}>{label}</RowLabel> : <div>{label}</div>)}
        {description && <RowDescription>{description}</RowDescription>}
      </RowText>
      <Control>{children}</Control>
    </RowFrame>
  )
}

const InlineTag = styled(Tag)`
  margin-left: 6px;
`

export const RestartTag = () => {
  const { t } = useTranslation('setting')
  return (
    <InlineTag minimal intent={Intent.WARNING}>
      {t('Restart required')}
    </InlineTag>
  )
}

interface SwitchRowProps {
  id?: string
  configName: string
  defaultValue?: boolean
  label: ReactNode
  description?: ReactNode
  disabled?: boolean
  indent?: boolean
  requiresRestart?: boolean
}

/** A boolean setting: the whole row is the switch's label, indicator at the end. */
export const SwitchRow = ({
  id,
  configName,
  defaultValue,
  label,
  description,
  disabled,
  indent,
  requiresRestart,
}: SwitchRowProps) => {
  const anchor = useSettingAnchor(id)
  const isModified = useIsAnchorModified(anchor)
  return (
    <RowFrame
      id={anchor}
      data-setting-anchor={anchor}
      $indent={indent}
      $stacked
      $modified={isModified}
    >
      <RowText>
        <SwitchConfig
          configName={configName}
          defaultValue={defaultValue}
          disabled={disabled}
          alignIndicator={Alignment.END}
          label={
            <>
              {label}
              {requiresRestart && <RestartTag />}
            </>
          }
        />
        {description && <RowDescription>{description}</RowDescription>}
      </RowText>
    </RowFrame>
  )
}

const TileGrid = styled.div<{ $columns: number; $narrowColumns: number }>`
  display: grid;
  grid-template-columns: repeat(${({ $columns }) => $columns}, minmax(0, 1fr));
  gap: 6px;
  width: 100%;

  @container settings-page (max-width: 479px) {
    grid-template-columns: repeat(${({ $narrowColumns }) => $narrowColumns}, minmax(0, 1fr));
  }

  /* icon beside the label at button height; a long label wraps instead of widening the grid */
  .bp6-button {
    justify-content: flex-start;
    gap: 6px;
    min-height: 32px;
    padding: 4px 8px;
    white-space: normal;
    text-align: left;
    line-height: 1.25;
  }
`

export interface OptionTile {
  key: string
  label: ReactNode
  icon: React.JSX.Element
  active: boolean
  onClick: () => void
}

/** A labelled, pictured choice between a few mutually exclusive options. */
export const OptionTiles = ({ options }: { options: OptionTile[] }) => (
  // in a narrow panel an even set goes two by two; an odd one becomes a list, since three
  // labels side by side at 360px would each wrap to two or three lines
  <TileGrid $columns={options.length} $narrowColumns={options.length % 2 === 0 ? 2 : 1}>
    {options.map(({ key, label, icon, active, onClick }) => (
      <Button
        key={key}
        variant={active ? 'solid' : 'outlined'}
        intent={active ? Intent.PRIMARY : Intent.NONE}
        aria-pressed={active}
        onClick={onClick}
        icon={icon}
        text={label}
      />
    ))}
  </TileGrid>
)
