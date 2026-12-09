/**
 * Hooks for a Blueprint tab strip that has to fit panels of any width: poi's panels can be
 * narrow inside a wide window (split tab area, overlay panel), and labels vary a lot by locale.
 */
import type { Tabs } from '@blueprintjs/core'
import type { RefObject } from 'react'

import { useLayoutEffect, useState } from 'react'

/**
 * Whether an in-flow child sticks out past the element's right edge. Not `scrollWidth`: that also
 * counts absolutely positioned children, and Blueprint's selection indicator keeps its old offset
 * until it is re-placed, so a stale indicator would read as overflow.
 */
const overflows = (element: HTMLElement): boolean => {
  const edge = element.getBoundingClientRect().right
  return Array.from(element.children).some(
    (child) =>
      child instanceof HTMLElement &&
      getComputedStyle(child).position !== 'absolute' &&
      child.getBoundingClientRect().right > edge + 0.5,
  )
}

/**
 * Picks the roomiest of `levels` (ordered roomiest first) at which the element `selector`
 * matches inside `frameRef` does not overflow horizontally. Each level is tried by writing it to
 * the element's `data-density`, so styles keyed on that attribute decide what a level hides.
 * Re-measures when the element resizes and when `contentKey` changes (labels, locale).
 * While `enabled` is false the first level is applied without measuring.
 */
export const useFitDensity = <T extends string>(
  frameRef: RefObject<HTMLElement | null>,
  selector: string,
  levels: readonly [T, ...T[]],
  contentKey: string,
  enabled = true,
): T => {
  const [density, setDensity] = useState<T>(levels[0])

  useLayoutEffect(() => {
    const target = frameRef.current?.querySelector<HTMLElement>(selector)
    if (!target) return

    if (!enabled) {
      target.dataset.density = levels[0]
      return
    }

    const measure = () => {
      // A hidden pane (content-visibility, display: none) reports no width; keep the last pick.
      if (target.clientWidth === 0) return
      let fitting = levels[levels.length - 1] ?? levels[0]
      for (const level of levels) {
        target.dataset.density = level
        if (!overflows(target)) {
          fitting = level
          break
        }
      }
      target.dataset.density = fitting
      setDensity(fitting)
    }

    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(target)
    return () => observer.disconnect()
  }, [frameRef, selector, levels, contentKey, enabled])

  return enabled ? density : levels[0]
}

/**
 * Blueprint only moves the selection indicator when the selected tab or the tab children
 * change, so a resized panel (splitter drag, window resize, density switch) leaves it under the
 * wrong tab. Re-place it whenever the strip or any tab changes size.
 */
export const useTabIndicatorSync = (
  tabsRef: RefObject<Tabs | null>,
  frameRef: RefObject<HTMLElement | null>,
  contentKey: string,
) => {
  useLayoutEffect(() => {
    const list = frameRef.current?.querySelector<HTMLElement>(`.bp6-tab-list`)
    if (!list) return

    const observer = new ResizeObserver(() => {
      const tabs = tabsRef.current
      if (tabs != null && 'moveSelectionIndicator' in tabs) {
        // @ts-expect-error moveSelectionIndicator is private; Blueprint has no public re-layout
        tabs.moveSelectionIndicator(false)
      }
    })
    observer.observe(list)
    list.querySelectorAll('[role="tab"]').forEach((tab) => observer.observe(tab))
    return () => observer.disconnect()
  }, [tabsRef, frameRef, contentKey])
}
