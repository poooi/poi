import type { RootState } from 'views/redux/reducer-factory'

import { Button, Position, Tooltip } from '@blueprintjs/core'
import React, { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { useSelector } from 'react-redux'
import { css, keyframes, styled } from 'styled-components'

/**
 * The modal base shared by the global search and the quest detail: a dimmed
 * backdrop over the panel area (never the game view) with an opaque panel near
 * its top, animated like the plugin drawer so the overlays feel like one app.
 */

export const PANEL_AREA_ID = 'poi-app-area'

const backdropReveal = keyframes`
  from { opacity: 0; }
  to   { opacity: 1; }
`

const backdropDismiss = keyframes`
  from { opacity: 1; }
  to   { opacity: 0; }
`

const panelReveal = keyframes`
  from { opacity: 0; transform: translateY(-8px) scale(0.97); }
  to   { opacity: 1; transform: translateY(0)    scale(1);    }
`

const panelDismiss = keyframes`
  from { opacity: 1; transform: translateY(0)    scale(1);    }
  to   { opacity: 0; transform: translateY(-8px) scale(0.97); }
`

export interface AnimatedProps {
  $closing?: boolean
  $noAnimation?: boolean
}

export const ModalBackdrop = styled.div<AnimatedProps>`
  position: absolute;
  inset: 0;

  /* Above the tab area (which tops out at 18) but below Blueprint's overlay
     layer at 20, so real modals — the quit prompt, plugin dialogs — draw over
     this panel rather than under it. It also puts the panel's own popovers and
     tooltips, which portal at 20, above it for free. */
  z-index: 19;
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding: 6vh 12px 12px;
  background: rgb(0 0 0 / 0.35);
  will-change: opacity;
  ${({ $closing, $noAnimation }) =>
    $noAnimation
      ? css`
          animation: none;
        `
      : $closing
        ? css`
            animation: ${backdropDismiss} 0.15s cubic-bezier(0.4, 0, 1, 1) forwards;
          `
        : css`
            animation: ${backdropReveal} 0.2s cubic-bezier(0, 0, 0.2, 1) forwards;
          `}
`

// The panel deliberately does not use Blueprint's Card: its content has to stay
// readable over whatever the tab area is showing behind it, so the background is
// the theme's opaque token rather than a translucent surface.
export const ModalPanel = styled.div<AnimatedProps & { $maxWidth?: number }>`
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
  max-width: ${({ $maxWidth = 720 }) => `${$maxWidth}px`};
  max-height: 100%;
  padding: 10px;
  border: 1px solid rgb(128 128 128 / 0.35);
  border-radius: 6px;

  /* Scrolling content may be pulled out over the bottom padding to put its scroll
     shadow on the panel edge, which would otherwise square off the corners. */
  overflow: hidden;
  background: var(--poi-background-color-opaque, rgb(47 52 60));
  box-shadow:
    0 0 0 1px rgb(0 0 0 / 0.2),
    0 8px 24px rgb(0 0 0 / 0.4);
  will-change: transform, opacity;
  ${({ $closing, $noAnimation }) =>
    $noAnimation
      ? css`
          animation: none;
        `
      : $closing
        ? css`
            animation: ${panelDismiss} 0.15s cubic-bezier(0.4, 0, 1, 1) forwards;
          `
        : css`
            animation: ${panelReveal} 0.2s cubic-bezier(0, 0, 0.2, 1) forwards;
          `}
`

/**
 * The close button belongs to the panel, not to its first row: once that row is
 * narrow enough to wrap, a button at the end of the flow lands wherever the last
 * line happens to end. Pinned to the corner it stays where a close button is
 * looked for; the first row leaves `MODAL_CLOSE_ROOM` free for it.
 */
const CloseSlot = styled.div`
  position: absolute;
  top: 10px;
  right: 10px;
`

export const MODAL_CLOSE_ROOM = '34px'

/**
 * Open modals, bottom to top. They stack in the order they were opened (each is
 * appended to the panel area as it mounts), and Escape dismisses only the top one:
 * a search opened from the quest detail returns to it.
 */
const openModals: symbol[] = []

type Presence = 'closed' | 'open' | 'closing'

export interface PanelModalState {
  presence: Presence
  isOpen: boolean
  noAnimation: boolean
  open: () => void
  close: () => void
  /** the exit animation has finished */
  finish: () => void
}

/**
 * Open/closed state for a `PanelModal`. Closing keeps the panel mounted for the
 * exit animation, the same way the plugin drawer does; under 'Enable Smooth
 * Transition' = off that is skipped and the modal appears and disappears
 * outright. Re-opening mid-dismissal cancels it rather than queueing a second
 * cycle.
 */
export function usePanelModalState(): PanelModalState {
  const enableTransition = useSelector(
    (state: RootState): boolean => state.config?.poi?.transition?.enable ?? true,
  )
  const noAnimation = !enableTransition
  const [presence, setPresence] = useState<Presence>('closed')
  const open = useCallback(() => setPresence('open'), [])
  const close = useCallback(
    () => setPresence((prev) => (prev === 'open' ? (noAnimation ? 'closed' : 'closing') : prev)),
    [noAnimation],
  )
  const finish = useCallback(
    () => setPresence((prev) => (prev === 'closing' ? 'closed' : prev)),
    [],
  )
  return { presence, isOpen: presence === 'open', noAnimation, open, close, finish }
}

export interface PanelModalProps {
  modal: PanelModalState
  children: React.ReactNode
  /** on the backdrop */
  className?: string
  /** on the panel */
  panelClassName?: string
  panelRef?: React.Ref<HTMLDivElement>
  maxWidth?: number
  'aria-label'?: string
}

/**
 * Rendered into the panel area when there is one, so a modal opened from deep in
 * a panel still covers all the panels and nothing else; without one (Storybook)
 * it stays where it is, positioned against its nearest positioned ancestor.
 */
export const PanelModal = ({
  modal: { presence, isOpen, noAnimation, close: onClose, finish },
  children,
  className,
  panelClassName,
  panelRef,
  maxWidth,
  'aria-label': ariaLabel,
}: PanelModalProps) => {
  const { t } = useTranslation('main')

  useEffect(() => {
    if (!isOpen) return
    const self = Symbol('panel-modal')
    openModals.push(self)
    const handleKeyDown = (e: KeyboardEvent) => {
      // An open IME candidate window consumes Escape itself; dismissing the
      // panel here would also throw away the text being composed.
      if (e.isComposing || e.keyCode === 229) return
      if (e.key === 'Escape' && openModals.at(-1) === self) onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      openModals.splice(openModals.indexOf(self), 1)
    }
  }, [isOpen, onClose])

  if (presence === 'closed') return null

  const closing = presence === 'closing'
  const modal = (
    <ModalBackdrop
      className={className}
      $closing={closing}
      $noAnimation={noAnimation}
      onMouseDown={onClose}
      // The panel's animation is the same length, so either finishing is a fine cue.
      onAnimationEnd={
        !noAnimation && closing
          ? (e: React.AnimationEvent<HTMLDivElement>) => {
              if (e.target === e.currentTarget) finish()
            }
          : undefined
      }
    >
      <ModalPanel
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        className={panelClassName}
        $closing={closing}
        $noAnimation={noAnimation}
        $maxWidth={maxWidth}
        onMouseDown={(e: React.MouseEvent) => e.stopPropagation()}
      >
        {children}
        <CloseSlot>
          <Tooltip content={t('main:Close')} position={Position.TOP}>
            <Button minimal icon="cross" aria-label={t('main:Close')} onClick={onClose} />
          </Tooltip>
        </CloseSlot>
      </ModalPanel>
    </ModalBackdrop>
  )

  const area = document.getElementById(PANEL_AREA_ID)
  return area ? createPortal(modal, area) : modal
}
