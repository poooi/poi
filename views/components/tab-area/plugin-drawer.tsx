import type { RootState } from 'views/redux/reducer-factory'
import type { Plugin } from 'views/services/plugin-manager'

import React, { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useStore } from 'react-redux'
import { config } from 'views/env'
import { getPluginLauncher } from 'views/services/plugin-manager/runtime'

import type { PluginRearrangeState } from './plugin-rearrange-context'

import { PluginContextMenuHint } from './plugin-context-menu-hint'
import PluginDropdownMenuItem from './plugin-dropdown-menu-item'
import { mergePluginOrder, movePluginId, sortPlugins } from './plugin-order'
import { PluginRearrangeContext } from './plugin-rearrange-context'
import {
  DrawerScrollShadow,
  PluginDrawerCard,
  PluginDrawerOverlay,
  PluginNonIdealState,
} from './styles'

const REORDER_ANIMATION_ID = 'plugin-reorder'

interface PluginDrawerProps {
  plugins: Plugin[]
  activeMainTab: string
  isWindowMode: (plugin: Plugin) => boolean
  onOpenWindow: (plugin: Plugin) => void
  onSelectTab: (id: string) => void
  handlePluginPin: (plugin: Plugin) => void
  onSelect: (plugin: Plugin) => void
  onClose: () => void
  closing?: boolean
  onCloseAnimationEnd: () => void
  noAnimation?: boolean
}

export const PluginDrawer = ({
  plugins,
  activeMainTab,
  isWindowMode,
  onOpenWindow,
  handlePluginPin,
  onSelect,
  onClose,
  closing,
  onCloseAnimationEnd,
  noAnimation = false,
}: PluginDrawerProps): React.ReactElement => {
  const { t } = useTranslation(['setting'])
  const store = useStore<RootState>()

  // Rearrange mode is drawer state, so closing the drawer (unmounting it) ends it.
  const [rearranging, setRearranging] = useState(false)
  const [draggingId, setDraggingId] = useState<string | null>(null)
  // The order shown while a drag is in flight; committed to config when the drag lands.
  const [draftOrder, setDraftOrder] = useState<string[] | null>(null)
  // The same drag session for event handlers, which must not wait for a re-render.
  const dragRef = useRef<{ id: string; order: string[]; overId?: string } | null>(null)

  const displayedPlugins = useMemo(() => {
    if (!draftOrder) return plugins
    const byId = new Map(plugins.map((plugin) => [plugin.id, plugin]))
    return draftOrder.flatMap((id) => byId.get(id) ?? [])
  }, [plugins, draftOrder])

  // FLIP: when the order changes, start each moved tile in the slot it was painted in and let
  // it slide to its new one. Slots are measured now rather than remembered, so a resize or a
  // scroll between two orders is not mistaken for movement.
  const overlayRef = useRef<HTMLUListElement>(null)
  const previousOrder = useRef<string[]>([])
  const orderKey = displayedPlugins.map((plugin) => plugin.id).join()
  useLayoutEffect(() => {
    const overlay = overlayRef.current
    if (!overlay) return
    const tiles = Array.from(overlay.querySelectorAll<HTMLElement>('[data-plugin-id]')).map(
      (element) => {
        // A tile still sliding from the last change is painted with that slide's offset on top
        // of its new slot; keep the offset so an interrupted slide carries on from there.
        const painted = element.getBoundingClientRect()
        const running =
          element.getAnimations?.().filter(({ id }) => id === REORDER_ANIMATION_ID) ?? []
        running.forEach((animation) => animation.cancel())
        const slot = running.length ? element.getBoundingClientRect() : painted
        return { element, id: element.dataset.pluginId ?? '', painted, slot }
      },
    )
    const previousIndex = new Map(previousOrder.current.map((id, index) => [id, index]))
    previousOrder.current = tiles.map(({ id }) => id)
    if (noAnimation || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    tiles.forEach(({ element, id, painted, slot }) => {
      const from = tiles[previousIndex.get(id) ?? -1]?.slot
      if (!from || typeof element.animate !== 'function') return
      // Where it was painted: its old slot plus any slide offset it was still carrying.
      const dx = from.left + (painted.left - slot.left) - slot.left
      const dy = from.top + (painted.top - slot.top) - slot.top
      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) return
      element.animate(
        [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'translate(0, 0)' }],
        { id: REORDER_ANIMATION_ID, duration: 200, easing: 'cubic-bezier(0.2, 0, 0, 1)' },
      )
    })
  }, [orderKey, noAnimation])

  const endDrag = () => {
    dragRef.current = null
    setDraggingId(null)
    setDraftOrder(null)
  }

  const rearrange = useMemo<PluginRearrangeState>(
    () => ({
      rearranging,
      draggingId,
      toggle: () => {
        setRearranging((current) => !current)
        endDrag()
      },
      onDragStart: (id) => {
        const order = plugins.map((plugin) => plugin.id)
        dragRef.current = { id, order }
        setDraggingId(id)
        setDraftOrder(order)
      },
      // A drop already committed and cleared the session; anything else reverts.
      onDragEnd: endDrag,
    }),
    [rearranging, draggingId, plugins],
  )

  const saveOrder = (visibleOrder: string[]) => {
    const state = store.getState()
    const pluginConfig = state.config?.poi?.plugin
    const fullOrder = sortPlugins(state.plugins, pluginConfig?.order, pluginConfig?.favorite).map(
      (plugin) => plugin.id,
    )
    config.set('poi.plugin.order', mergePluginOrder(fullOrder, visibleOrder))
  }

  // The grid is the drop target. A drop is only allowed where dragenter and dragover are
  // cancelled, and handling it here, delegated, does not depend on which tile node React
  // moves while the order changes under the pointer.
  const handleDragOver = (e: React.DragEvent<HTMLElement>) => {
    const drag = dragRef.current
    if (!drag) return
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    const targetId =
      e.target instanceof Element
        ? e.target.closest('[data-plugin-id]')?.getAttribute('data-plugin-id')
        : null
    // Act once per tile entered: dragover keeps firing on the tile just moved past until the
    // re-render lands, and reacting to it again would swap the pair straight back.
    if (!targetId || targetId === drag.overId) return
    drag.overId = targetId
    if (targetId === drag.id) return
    const order = movePluginId(drag.order, drag.id, targetId)
    if (order.join() === drag.order.join()) return
    drag.order = order
    setDraftOrder(order)
  }

  const handleDrop = (e: React.DragEvent<HTMLElement>) => {
    const drag = dragRef.current
    if (!drag) return
    e.preventDefault()
    saveOrder(drag.order)
    endDrag()
  }

  const cardProps = {
    $closing: closing,
    $noAnimation: noAnimation,
    onAnimationEnd:
      !noAnimation && closing
        ? (e: React.AnimationEvent<HTMLDivElement>) => {
            if (e.target === e.currentTarget) onCloseAnimationEnd()
          }
        : undefined,
  }

  if (plugins.length === 0) {
    return (
      <PluginDrawerCard {...cardProps}>
        <DrawerScrollShadow>
          <PluginDrawerOverlay>
            <PluginNonIdealState
              icon="cloud-download"
              title={t('setting:No plugin found')}
              description={t('setting:Install plugins in settings')}
            />
          </PluginDrawerOverlay>
        </DrawerScrollShadow>
      </PluginDrawerCard>
    )
  }

  return (
    <PluginRearrangeContext.Provider value={rearrange}>
      <PluginDrawerCard {...cardProps}>
        <DrawerScrollShadow>
          <PluginContextMenuHint />
          <PluginDrawerOverlay
            ulRef={overlayRef}
            onDragEnter={handleDragOver}
            onDragOver={handleDragOver}
            onDrop={handleDrop}
          >
            {displayedPlugins.map((plugin) => {
              const launch = getPluginLauncher(plugin)
              const isTab = !launch && !isWindowMode(plugin)
              const handleClick = () => {
                if (isTab) {
                  onSelect(plugin)
                } else {
                  onClose()
                  if (launch) {
                    launch()
                  } else {
                    onOpenWindow(plugin)
                  }
                }
              }
              return (
                <PluginDropdownMenuItem
                  key={plugin.id}
                  onClick={handleClick}
                  id={activeMainTab === plugin.id ? '' : plugin.id}
                  plugin={plugin}
                  handlePluginPin={handlePluginPin}
                />
              )
            })}
          </PluginDrawerOverlay>
        </DrawerScrollShadow>
      </PluginDrawerCard>
    </PluginRearrangeContext.Provider>
  )
}
