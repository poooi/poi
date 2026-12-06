import type { BrowserWindow, Display, Rectangle } from 'electron'

import { debounce } from 'lodash'

// Moving / resizing a window emits a burst of events, and every write hits the
// config file synchronously, so only the last change of a gesture is persisted.
const SAVE_DELAY = 1000

export interface WindowBoundsState extends Rectangle {
  isMaximized: boolean
  isFullScreen: boolean
}

/** Geometry that may be persisted before a window is ever moved. */
export interface WindowRect {
  x?: number
  y?: number
  width: number
  height: number
}

/** The only part of a display this module needs, so tests can use plain objects. */
type DisplayArea = Pick<Display, 'workArea'>

// Half-open range check: a coordinate exactly on the far edge is outside the
// work area, matching how Electron's `workArea` describes a rectangle.
const inRange = (n: number | undefined, min: number, range: number): boolean =>
  n != null && n >= min && n < min + range

/**
 * Whether a point falls inside a display's work area.
 *
 * Work areas can have negative coordinates (a monitor placed to the left or
 * above the primary one), so this compares against the work area's own origin
 * instead of assuming it starts at 0/0.
 */
export const isPointWithinDisplay = (
  x: number | undefined,
  y: number | undefined,
  display: DisplayArea,
): boolean => {
  const wa = display.workArea
  return inRange(x, wa.x, wa.width) && inRange(y, wa.y, wa.height)
}

/**
 * Keep a window's position when it is still visible on one of `displays`, and
 * otherwise move it to the primary work area's origin.
 *
 * A display may have been unplugged since the position was saved, so callers
 * must pass the current display list rather than trusting persisted bounds.
 */
export const normalizeWindowPosition = (
  position: { x?: number; y?: number },
  displays: readonly DisplayArea[],
  primaryWorkArea: Rectangle,
): { x: number; y: number } => {
  const { x, y } = position
  if (x != null && y != null && displays.some((display) => isPointWithinDisplay(x, y, display))) {
    return { x, y }
  }
  return { x: primaryWorkArea.x, y: primaryWorkArea.y }
}

/** The display state a saved rectangle is validated against. */
export interface WindowDisplayEnvironment {
  displays: readonly DisplayArea[]
  primaryWorkArea: Rectangle
}

/**
 * Restore a saved rectangle against the current displays.
 *
 * Missing coordinates mean the window was never placed, so the caller's default
 * geometry is used untouched (including its size) and the display environment is
 * never queried. Coordinates that exist but are no longer visible — a
 * disconnected monitor, for example — keep the saved size and only fall back to
 * the primary work area's origin.
 *
 * `getEnvironment` is called at restore time rather than captured earlier, so a
 * monitor that was replaced or disconnected since the window was last opened is
 * reflected in the fallback.
 */
export const normalizeWindowRect = (
  savedBounds: Partial<Rectangle> | undefined,
  defaultRect: WindowRect,
  getEnvironment: () => WindowDisplayEnvironment,
): WindowRect => {
  if (savedBounds == null || savedBounds.x == null || savedBounds.y == null) {
    return { ...defaultRect }
  }
  const { displays, primaryWorkArea } = getEnvironment()
  return {
    ...normalizeWindowPosition(savedBounds, displays, primaryWorkArea),
    width: savedBounds.width ?? defaultRect.width,
    height: savedBounds.height ?? defaultRect.height,
  }
}

/**
 * Persist a window's bounds whenever the user moves, resizes, maximizes or
 * fullscreens it.
 *
 * The reported rectangle is `getNormalBounds()`, i.e. the bounds the window will
 * be restored to, so a maximized / fullscreen window keeps its restore geometry
 * alongside the flags.
 *
 * @returns a disposer that flushes any pending write and detaches the listeners
 */
export const watchWindowBounds = (
  win: BrowserWindow,
  save: (state: WindowBoundsState) => void,
): (() => void) => {
  const handleBoundsChange = debounce(() => {
    if (win.isDestroyed()) {
      return
    }
    try {
      save({
        ...win.getNormalBounds(),
        isMaximized: win.isMaximized(),
        isFullScreen: win.isFullScreen(),
      })
    } catch (e) {
      console.error(e)
    }
  }, SAVE_DELAY)

  const flush = () => {
    handleBoundsChange.flush()
  }

  win.on('move', handleBoundsChange)
  win.on('resize', handleBoundsChange)
  // Bounds don't change when only the maximized / fullscreen flag flips
  win.on('maximize', handleBoundsChange)
  win.on('unmaximize', handleBoundsChange)
  win.on('enter-full-screen', handleBoundsChange)
  win.on('leave-full-screen', handleBoundsChange)
  // The window is still alive on 'close', so a pending write can be flushed here
  win.on('close', flush)

  return () => {
    flush()
    if (!win.isDestroyed()) {
      win.off('move', handleBoundsChange)
      win.off('resize', handleBoundsChange)
      win.off('maximize', handleBoundsChange)
      win.off('unmaximize', handleBoundsChange)
      win.off('enter-full-screen', handleBoundsChange)
      win.off('leave-full-screen', handleBoundsChange)
      win.off('close', flush)
    }
  }
}

/**
 * Apply a previously saved maximized / fullscreen state to a freshly opened
 * window. Bounds themselves are restored through the window's creation options.
 */
export const restoreWindowState = (
  win: BrowserWindow,
  state: Partial<Pick<WindowBoundsState, 'isMaximized' | 'isFullScreen'>> | undefined,
): void => {
  if (!state || win.isDestroyed()) {
    return
  }
  if (state.isFullScreen && win.isFullScreenable()) {
    win.setFullScreen(true)
  } else if (state.isMaximized && win.isMaximizable()) {
    win.maximize()
  }
}
