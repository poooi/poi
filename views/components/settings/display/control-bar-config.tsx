import {
  Button,
  ButtonGroup,
  Classes,
  Icon,
  type IconName,
  Intent,
  SegmentedControl,
} from '@blueprintjs/core'
import React, { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { styled } from 'styled-components'
import { AlternateIcon } from 'views/components/info/alternate-icon'
import {
  ALTERNATE_ACTION_IDS,
  ALTERNATE_MODES,
  type AlternateMode,
  alternateModeOf,
  CHEVRON,
  type ControlActionId,
  type ControlItemId,
  type ControlLayout,
  type ControlPlacement,
  type ControlZone,
  CONTROL_PLACEMENTS,
  moveControlItem,
  placementOf,
  setControlPlacement,
  setAlternateMode,
  shiftControlItem,
} from 'views/components/info/control-layout'
import {
  resetControlLayout,
  saveControlLayout,
  useControlLayout,
} from 'views/components/info/use-control-layout'
import { Section } from 'views/components/settings/components/section'
import { RowDescription } from 'views/components/settings/components/setting-row'

import { settingEntryAnchor } from '../schema-types'
import { type ItemBox, pickInsertion, verticalDistance } from './drop-position'
import { CONTROL_BAR_ANCHOR } from './schema'

/** Same as CONTROL_BAR_SETTINGS_ANCHOR in views/components/info/control.tsx. */
const ANCHOR = settingEntryAnchor('display.control-bar', CONTROL_BAR_ANCHOR)

/** Names and icons as the bar shows them, without the volume / lock state. */
const ACTIONS: Record<
  ControlActionId,
  { label: string; icon: IconName; altLabel?: string; altIcon?: IconName }
> = {
  devtools: {
    label: 'others:Developer Tools',
    icon: 'console',
    altLabel: 'others:Game view developer tools',
    altIcon: 'application',
  },
  screenshot: {
    label: 'others:Take a screenshot',
    icon: 'camera',
    altLabel: 'others:Copy screenshot to clipboard',
    altIcon: 'clipboard',
  },
  volume: { label: 'setting:Mute or unmute the game', icon: 'volume-up' },
  cacheDir: { label: 'others:Open cache dir', icon: 'social-media' },
  screenshotDir: { label: 'others:Open screenshot dir', icon: 'media' },
  adjust: {
    label: 'others:Auto adjust',
    icon: 'fullscreen',
    altLabel: 'others:Unlock game view',
    altIcon: 'unlock',
  },
  lock: { label: 'setting:Lock or unlock the panel', icon: 'lock' },
  refresh: {
    label: 'others:Refresh game',
    icon: 'refresh',
    altLabel: 'others:Reload game',
    altIcon: 'application',
  },
}

const PLACEMENT_LABELS: Record<ControlPlacement, string> = {
  bar: 'Bar',
  drawer: 'Drawer',
  hidden: 'Hidden',
}

const ALTERNATE_LABELS: Record<AlternateMode, { label: string; help: string }> = {
  popup: { label: 'Popup', help: 'control-bar-alternate-popup' },
  separate: { label: 'Separate', help: 'control-bar-alternate-separate' },
  contextmenu: { label: 'Right click only', help: 'control-bar-alternate-contextmenu' },
}

const muted = 'rgb(128 128 128 / 0.3)'
const primary = 'var(--bp-intent-primary-rest)'

/** Sized to the 11px group caption beside it rather than to a regular small button. */
const ResetButton = styled(Button)`
  min-height: 20px;
  padding: 0 6px;
  gap: 4px;
  font-size: 11px;
  line-height: 16px;
`

const Body = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
`

const ZoneLabel = styled.div`
  display: flex;
  gap: 6px;
  align-items: baseline;
  margin-bottom: 4px;
  font-size: 12px;
`

const ZoneBox = styled.div<{ $row: boolean; $over: boolean }>`
  display: flex;
  flex-wrap: wrap;
  align-items: stretch;
  row-gap: 4px;
  min-height: 40px;
  box-sizing: border-box;
  padding: 4px;
  border-radius: 4px;
  border: 1px ${({ $row }) => ($row ? 'solid' : 'dashed')}
    ${({ $over }) => ($over ? primary : muted)};
  background: ${({ $row }) => ($row ? 'rgb(128 128 128 / 0.12)' : 'transparent')};
`

/** One item's slot in a zone; the drawer side of the row is tinted. */
const Cell = styled.div<{ $drawer: boolean }>`
  position: relative;
  display: flex;
  align-items: center;
  padding: 0 2px;
  background: ${({ $drawer }) => ($drawer ? 'rgb(128 128 128 / 0.18)' : 'transparent')};
`

const Chip = styled.div<{ $selected: boolean; $faded: boolean }>`
  display: flex;
  border-radius: 3px;
  outline: 2px solid ${({ $selected }) => ($selected ? primary : 'transparent')};
  outline-offset: 1px;
  opacity: ${({ $faded }) => ($faded ? 0.45 : 1)};
  cursor: grab;

  .bp6-button {
    cursor: grab;
  }
`

/**
 * Drop position, drawn over the gap between two cells. It must not take up space: pushing the
 * buttons aside would move the gap under the pointer and make the marker flicker between
 * neighbouring positions.
 */
const Marker = styled.span<{ $end?: boolean }>`
  position: absolute;
  top: 50%;
  left: ${({ $end }) => ($end ? 'auto' : '-1px')};
  right: ${({ $end }) => ($end ? '-1px' : 'auto')};
  width: 2px;
  height: 26px;
  border-radius: 1px;
  background: ${primary};
  transform: translateY(-50%);
  pointer-events: none;
`

/** Looks like the bar's own popup: the alternate button floating above its action. */
const PopupPreview = styled.span`
  position: absolute;
  bottom: calc(100% + 4px);
  left: 2px;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  border-radius: 3px;
  background: var(--bp-surface-background-color-default-rest, #2f343c);
  box-shadow: 0 2px 8px rgb(0 0 0 / 0.4);
  pointer-events: none;
`

/** A small drawing of how the selected mode looks on the bar. */
const ModePicture = styled.div`
  display: grid;
  grid-template-columns: 30px 30px;
  grid-template-rows: 30px 30px;
  gap: 4px 0;
  flex: none;
  padding: 4px;
  border-radius: 4px;
  background: rgb(128 128 128 / 0.12);

  > span {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 30px;
    height: 30px;
    border-radius: 3px;
  }

  .mode-popup {
    grid-area: 1 / 1;
    background: var(--bp-surface-background-color-default-rest, #2f343c);
    box-shadow: 0 2px 6px rgb(0 0 0 / 0.35);
  }

  .mode-main {
    grid-area: 2 / 1;
  }

  .mode-side {
    grid-area: 2 / 2;
  }

  .mode-pointer {
    grid-area: 1 / 2;
    opacity: 0.7;
  }
`

const ModeHelp = styled.div`
  grid-column: 2;
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
`

const ModePreview = ({
  mode,
  icon,
  altIcon,
}: {
  mode: AlternateMode
  icon: IconName
  altIcon: IconName
}) => (
  <ModePicture aria-hidden>
    {mode === 'popup' && (
      <span className="mode-popup">
        <AlternateIcon icon={icon} badge={altIcon} />
      </span>
    )}
    {mode === 'contextmenu' && (
      <span className="mode-pointer">
        <Icon icon="select" />
      </span>
    )}
    <span className="mode-main">
      <Icon icon={icon} />
    </span>
    {mode === 'separate' && (
      <span className="mode-side">
        <AlternateIcon icon={icon} badge={altIcon} />
      </span>
    )}
  </ModePicture>
)

const Empty = styled.span.attrs({ className: Classes.TEXT_MUTED })`
  align-self: center;
  padding: 0 6px;
  font-size: 12px;
`

const Details = styled.div`
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  align-items: center;
  gap: 8px 12px;
  min-height: 92px;
  padding-top: 12px;
  border-top: 1px solid rgb(128 128 128 / 0.2);
`

const DetailsHead = styled.div`
  grid-column: 1 / -1;
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
`

const Ellipsis = styled.span`
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`

const FieldLabel = styled.span.attrs({ className: Classes.TEXT_MUTED })`
  font-size: 12px;
`

const Help = styled(FieldLabel)`
  grid-column: 1 / -1;
  line-height: 1.4;
`

const Field = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;
  min-width: 0;
`

interface DropTarget {
  zone: ControlZone
  /** insert before this item; null: at the end of the zone */
  before: ControlItemId | null
}

export const ControlBarConfig = () => {
  const { t } = useTranslation(['setting', 'others'])
  const layout = useControlLayout()
  const [selected, setSelected] = useState<ControlItemId | null>(null)
  const [dragging, setDragging] = useState<ControlItemId | null>(null)
  const [target, setTarget] = useState<DropTarget | null>(null)
  const [hovered, setHovered] = useState<ControlItemId | null>(null)
  const zoneRefs = useRef<Record<ControlZone, HTMLDivElement | null>>({ order: null, hidden: null })

  const save = (next: ControlLayout) => {
    if (next !== layout) saveControlLayout(next)
  }

  const endDrag = () => {
    setDragging(null)
    setTarget(null)
  }

  // While a drag is on, the whole window is a drop area: the zone is the one nearest the
  // pointer vertically, and the gap follows its x position, so straying off the thin row
  // keeps aiming instead of dropping nothing.
  useEffect(() => {
    if (dragging === null) return
    let current: DropTarget | null = null

    const locate = (x: number, y: number): DropTarget | null => {
      const zones: ControlZone[] = dragging === CHEVRON ? ['order'] : ['order', 'hidden']
      let best: { zone: ControlZone; element: HTMLDivElement; distance: number } | null = null
      for (const zone of zones) {
        const element = zoneRefs.current[zone]
        if (!element) continue
        const distance = verticalDistance(element.getBoundingClientRect(), y)
        if (!best || distance < best.distance) best = { zone, element, distance }
      }
      if (!best) return null
      const { zone, element } = best
      const boxes: ItemBox<ControlItemId>[] = []
      for (const id of zone === 'order' ? layout.order : layout.hidden) {
        const chip = element.querySelector(`[data-control-item="${id}"]`)
        if (!chip) continue
        const { left, right, top, bottom } = chip.getBoundingClientRect()
        boxes.push({ id, left, right, top, bottom })
      }
      return { zone, before: pickInsertion(boxes, x, y) }
    }

    const handleDragOver = (e: DragEvent) => {
      const next = locate(e.clientX, e.clientY)
      if (!next) return
      e.preventDefault()
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'move'
      if (current?.zone !== next.zone || current.before !== next.before) {
        current = next
        setTarget(next)
      }
    }

    const handleDrop = (e: DragEvent) => {
      const next = locate(e.clientX, e.clientY) ?? current
      if (!next) return
      e.preventDefault()
      const moved = moveControlItem(layout, dragging, next.zone, next.before)
      if (moved !== layout) saveControlLayout(moved)
      setDragging(null)
      setTarget(null)
    }

    // dragenter has to be accepted as well: when the pointer crosses onto another element,
    // an unhandled dragenter makes Chromium show the no-drop cursor until the next dragover
    window.addEventListener('dragenter', handleDragOver)
    window.addEventListener('dragover', handleDragOver)
    window.addEventListener('drop', handleDrop)
    return () => {
      window.removeEventListener('dragenter', handleDragOver)
      window.removeEventListener('dragover', handleDragOver)
      window.removeEventListener('drop', handleDrop)
    }
  }, [dragging, layout])

  const label = (id: ControlItemId) =>
    id === CHEVRON ? t('control-bar-chevron') : t(ACTIONS[id].label)

  const renderZone = (zone: ControlZone, items: readonly ControlItemId[]) => {
    const chevronAt = zone === 'order' ? items.indexOf(CHEVRON) : -1
    return (
      <ZoneBox
        ref={(element) => {
          zoneRefs.current[zone] = element
        }}
        $row={zone === 'order'}
        $over={target?.zone === zone}
      >
        {items.map((id, index) => {
          const action = id === CHEVRON ? null : ACTIONS[id]
          const mode = action && id !== CHEVRON ? alternateModeOf(layout, id) : null
          const hasAlternate = id !== CHEVRON && ALTERNATE_ACTION_IDS.has(id)
          return (
            <Cell key={id} $drawer={chevronAt >= 0 && index > chevronAt}>
              {dragging && target?.zone === zone && target.before === id && <Marker />}
              {dragging &&
                target?.zone === zone &&
                target.before === null &&
                index === items.length - 1 && <Marker $end />}
              <Chip
                draggable
                data-control-item={id}
                $selected={selected === id}
                $faded={dragging === id || zone === 'hidden'}
                onDragStart={(e) => {
                  e.dataTransfer.effectAllowed = 'move'
                  e.dataTransfer.setData('text/plain', id)
                  setDragging(id)
                  setSelected(id)
                }}
                onDragEnd={endDrag}
                onMouseEnter={() => setHovered(id)}
                onMouseLeave={() => setHovered((current) => (current === id ? null : current))}
              >
                {action ? (
                  <>
                    <Button
                      variant="minimal"
                      icon={action.icon}
                      aria-label={label(id)}
                      aria-pressed={selected === id}
                      title={label(id)}
                      onClick={() => setSelected(selected === id ? null : id)}
                    />
                    {hasAlternate &&
                      mode === 'popup' &&
                      hovered === id &&
                      !dragging &&
                      action.altIcon && (
                        <PopupPreview aria-hidden>
                          <AlternateIcon icon={action.icon} badge={action.altIcon} />
                        </PopupPreview>
                      )}
                    {hasAlternate && mode === 'separate' && action.altIcon && action.altLabel && (
                      <Button
                        variant="minimal"
                        icon={<AlternateIcon icon={action.icon} badge={action.altIcon} />}
                        aria-label={t(action.altLabel)}
                        title={t(action.altLabel)}
                        onClick={() => setSelected(selected === id ? null : id)}
                      />
                    )}
                  </>
                ) : (
                  <Button
                    variant="outlined"
                    intent={Intent.PRIMARY}
                    icon="chevron-right"
                    aria-label={label(id)}
                    aria-pressed={selected === id}
                    title={t('control-bar-chevron-help')}
                    onClick={() => setSelected(selected === id ? null : id)}
                  />
                )}
              </Chip>
            </Cell>
          )
        })}
        {items.length === 0 && <Empty>{t('control-bar-hidden-empty')}</Empty>}
      </ZoneBox>
    )
  }

  const renderDetails = () => {
    if (!selected) {
      return <FieldLabel>{t('control-bar-select-hint')}</FieldLabel>
    }
    const zone = layout.hidden.some((id) => id === selected) ? layout.hidden : layout.order
    const index = zone.indexOf(selected)
    const action = selected === CHEVRON ? null : ACTIONS[selected]
    return (
      <>
        <DetailsHead>
          <Icon icon={action ? action.icon : 'chevron-right'} />
          <Ellipsis>{label(selected)}</Ellipsis>
          <ButtonGroup variant="minimal" size="small">
            <Button
              icon="chevron-left"
              aria-label={t('Move left')}
              disabled={index <= 0}
              onClick={() => save(shiftControlItem(layout, selected, -1))}
            />
            <Button
              icon="chevron-right"
              aria-label={t('Move right')}
              disabled={index === zone.length - 1}
              onClick={() => save(shiftControlItem(layout, selected, 1))}
            />
          </ButtonGroup>
        </DetailsHead>
        {selected === CHEVRON || !action ? (
          <Help>{t('control-bar-chevron-help')}</Help>
        ) : (
          <>
            <FieldLabel>{t('Placement')}</FieldLabel>
            <Field>
              <SegmentedControl
                size="small"
                options={CONTROL_PLACEMENTS.map((place) => ({
                  value: place,
                  label: t(PLACEMENT_LABELS[place]),
                }))}
                value={placementOf(layout, selected)}
                onValueChange={(value) => {
                  const place = CONTROL_PLACEMENTS.find((p) => p === value)
                  // Re-picking the current placement would re-insert (and so reorder) the item.
                  if (place && place !== placementOf(layout, selected)) {
                    save(setControlPlacement(layout, selected, place))
                  }
                }}
              />
            </Field>
            {ALTERNATE_ACTION_IDS.has(selected) && action.altLabel && action.altIcon && (
              <>
                <FieldLabel>{t('Alternate')}</FieldLabel>
                <Field>
                  <SegmentedControl
                    size="small"
                    options={ALTERNATE_MODES.map((mode) => ({
                      value: mode,
                      label: t(ALTERNATE_LABELS[mode].label),
                    }))}
                    value={alternateModeOf(layout, selected)}
                    onValueChange={(value) => {
                      const mode = ALTERNATE_MODES.find((m) => m === value)
                      if (mode) save(setAlternateMode(layout, selected, mode))
                    }}
                  />
                </Field>
                <ModeHelp>
                  <ModePreview
                    mode={alternateModeOf(layout, selected)}
                    icon={action.icon}
                    altIcon={action.altIcon}
                  />
                  <FieldLabel>
                    {t(ALTERNATE_LABELS[alternateModeOf(layout, selected)].help, {
                      action: t(action.altLabel),
                    })}
                  </FieldLabel>
                </ModeHelp>
              </>
            )}
          </>
        )}
      </>
    )
  }

  const drawerEmpty = layout.order[layout.order.length - 1] === CHEVRON

  return (
    <Section
      id={ANCHOR}
      title={<span>{t('Control bar')}</span>}
      actions={
        <ResetButton
          size="small"
          variant="minimal"
          icon={<Icon icon="reset" size={12} />}
          onClick={resetControlLayout}
        >
          <span className={Classes.TEXT_MUTED}>{t('Reset to default')}</span>
        </ResetButton>
      }
    >
      <Body>
        <RowDescription>{t('control-bar-drag-hint')}</RowDescription>
        <div>
          <ZoneLabel>
            <strong>{t('Control bar')}</strong>
          </ZoneLabel>
          {renderZone('order', layout.order)}
          {drawerEmpty && <RowDescription>{t('control-bar-empty-drawer')}</RowDescription>}
        </div>
        <div>
          <ZoneLabel>
            <strong>{t('Hidden')}</strong>
          </ZoneLabel>
          {renderZone('hidden', layout.hidden)}
        </div>
        <Details>{renderDetails()}</Details>
      </Body>
    </Section>
  )
}
