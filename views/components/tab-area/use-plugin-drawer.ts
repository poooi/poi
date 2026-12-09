import type { RootState } from 'views/redux/reducer-factory'

import { useCallback, useEffect, useState } from 'react'
import { useSelector } from 'react-redux'

type DrawerState = 'closed' | 'open' | 'closing'

/** Longest the close animation may run before the drawer is removed anyway. */
const CLOSE_FALLBACK_MS = 200

/**
 * Open/close state of a plugin drawer, shared by the single panel's nav and the double layout's
 * plugin panel so both honour `poi.transition.enable` the same way. With transitions on, a
 * closing drawer stays mounted for its exit animation; a timer retires it in case
 * `animationend` never fires (a hidden pane does not run animations).
 */
export const usePluginDrawer = () => {
  const noAnimation = !useSelector(
    (state: RootState): boolean => state.config?.poi?.transition?.enable ?? true,
  )
  const [state, setState] = useState<DrawerState>('closed')

  useEffect(() => {
    if (state !== 'closing') return
    const timer = setTimeout(
      () => setState((current) => (current === 'closing' ? 'closed' : current)),
      CLOSE_FALLBACK_MS,
    )
    return () => clearTimeout(timer)
  }, [state])

  const close = useCallback(() => {
    setState((current) => {
      if (current !== 'open') return current
      return noAnimation ? 'closed' : 'closing'
    })
  }, [noAnimation])

  const toggle = useCallback(() => {
    if (state === 'closed') setState('open')
    else close()
  }, [state, close])

  /** Remove the drawer without its exit animation, e.g. when a nav tab takes over. */
  const dismiss = useCallback(() => setState('closed'), [])

  return {
    isOpen: state === 'open',
    isMounted: state !== 'closed',
    noAnimation,
    toggle,
    close,
    dismiss,
    drawerProps: {
      closing: state === 'closing',
      noAnimation,
      onClose: close,
      onCloseAnimationEnd: dismiss,
    },
  }
}
