/**
 * User layout of the control bar, stored as `poi.control`:
 *
 * - `order`: the visible buttons in order, with the chevron as one of them. Buttons before the
 *   chevron stay on the bar; buttons after it fold into the drawer the chevron opens.
 * - `hidden`: actions left off the bar.
 * - `alternate`: how an action shows its right-click alternate, for those not on the default
 *   `popup` (a button that pops up over the main one on hover): `separate` gives it a button of
 *   its own, `contextmenu` leaves it on right click only.
 */

export const CONTROL_ACTION_IDS = [
  'devtools',
  'screenshot',
  'volume',
  'cacheDir',
  'screenshotDir',
  'adjust',
  'lock',
  'refresh',
] as const

export type ControlActionId = (typeof CONTROL_ACTION_IDS)[number]

export const CHEVRON = 'chevron'

/** An item of the visible row: an action or the chevron. */
export type ControlItemId = ControlActionId | typeof CHEVRON

/** Actions that have a right-click alternate. */
export const ALTERNATE_ACTION_IDS: ReadonlySet<ControlActionId> = new Set([
  'devtools',
  'screenshot',
  'adjust',
  'refresh',
])

export type ControlPlacement = 'bar' | 'drawer' | 'hidden'

export const CONTROL_PLACEMENTS: readonly ControlPlacement[] = ['bar', 'drawer', 'hidden']

export type ControlZone = 'order' | 'hidden'

export type AlternateMode = 'popup' | 'separate' | 'contextmenu'

export const ALTERNATE_MODES: readonly AlternateMode[] = ['popup', 'separate', 'contextmenu']

export interface ControlLayout {
  order: readonly ControlItemId[]
  hidden: readonly ControlActionId[]
  /** only actions whose mode is not `popup` */
  alternate: Readonly<Partial<Record<ControlActionId, AlternateMode>>>
}

/** The bar before it became configurable: three buttons, the rest behind the chevron. */
export const DEFAULT_CONTROL_LAYOUT: ControlLayout = {
  order: [...CONTROL_ACTION_IDS.slice(0, 3), CHEVRON, ...CONTROL_ACTION_IDS.slice(3)],
  hidden: [],
  alternate: {},
}

const isActionId = (value: unknown): value is ControlActionId =>
  typeof value === 'string' && CONTROL_ACTION_IDS.some((id) => id === value)

const isAlternateMode = (value: unknown): value is AlternateMode =>
  typeof value === 'string' && ALTERNATE_MODES.some((mode) => mode === value)

const readAlternate = (stored: object): ControlLayout['alternate'] => {
  const value: unknown = 'alternate' in stored ? Reflect.get(stored, 'alternate') : undefined
  const alternate: Partial<Record<ControlActionId, AlternateMode>> = {}
  if (typeof value !== 'object' || value === null) return alternate
  for (const id of ALTERNATE_ACTION_IDS) {
    const mode: unknown = id in value ? Reflect.get(value, id) : undefined
    if (isAlternateMode(mode) && mode !== 'popup') alternate[id] = mode
  }
  return alternate
}

const readList = (value: object, key: string): unknown[] => {
  const list: unknown = key in value ? Reflect.get(value, key) : undefined
  return Array.isArray(list) ? list : []
}

/**
 * Turns whatever is stored (missing, hand-edited, from an older or newer poi) into a complete
 * layout. No usable `order` or `hidden` means the default layout. Otherwise unknown and
 * repeated items are dropped, a missing chevron goes at the end of the row, and actions the
 * stored layout lacks go back to their default side of the chevron.
 */
export const normalizeControlLayout = (stored: unknown): ControlLayout => {
  if (typeof stored !== 'object' || stored === null) return DEFAULT_CONTROL_LAYOUT
  const alternate = readAlternate(stored)
  const seen = new Set<ControlItemId>()
  const order: ControlItemId[] = []
  for (const id of readList(stored, 'order')) {
    if ((isActionId(id) || id === CHEVRON) && !seen.has(id)) {
      seen.add(id)
      order.push(id)
    }
  }
  const hidden: ControlActionId[] = []
  for (const id of readList(stored, 'hidden')) {
    if (isActionId(id) && !seen.has(id)) {
      seen.add(id)
      hidden.push(id)
    }
  }
  if (seen.size === 0) {
    return Object.keys(alternate).length === 0
      ? DEFAULT_CONTROL_LAYOUT
      : { ...DEFAULT_CONTROL_LAYOUT, alternate }
  }
  if (!seen.has(CHEVRON)) order.push(CHEVRON)
  for (const id of CONTROL_ACTION_IDS) {
    if (seen.has(id)) continue
    if (DEFAULT_CONTROL_LAYOUT.order.indexOf(id) < DEFAULT_CONTROL_LAYOUT.order.indexOf(CHEVRON)) {
      order.splice(order.indexOf(CHEVRON), 0, id)
    } else {
      order.push(id)
    }
  }
  return { order, hidden, alternate }
}

export const placementOf = (layout: ControlLayout, id: ControlActionId): ControlPlacement => {
  if (layout.hidden.includes(id)) return 'hidden'
  return layout.order.indexOf(id) < layout.order.indexOf(CHEVRON) ? 'bar' : 'drawer'
}

/**
 * Moves `id` into `zone`, right before `before` or at the end. The chevron always stays in
 * the visible row.
 */
export const moveControlItem = (
  layout: ControlLayout,
  id: ControlItemId,
  zone: ControlZone,
  before: ControlItemId | null = null,
): ControlLayout => {
  if (id === before) return layout
  if (zone === 'hidden' && id === CHEVRON) return layout
  const order = layout.order.filter((item) => item !== id)
  const hidden = layout.hidden.filter((item) => item !== id)
  const insert = <T extends ControlItemId>(list: T[], item: T) => {
    const at = before === null ? -1 : list.findIndex((other) => other === before)
    list.splice(at < 0 ? list.length : at, 0, item)
  }
  if (zone === 'hidden') {
    if (id !== CHEVRON) insert(hidden, id)
  } else {
    insert(order, id)
  }
  return { ...layout, order, hidden }
}

/** Swaps `id` with its neighbour in its zone; `delta` is -1 (left) or 1 (right). */
export const shiftControlItem = (
  layout: ControlLayout,
  id: ControlItemId,
  delta: -1 | 1,
): ControlLayout => {
  const swap = <T extends ControlItemId>(list: readonly T[]): T[] | null => {
    const from = list.findIndex((item) => item === id)
    const to = from + delta
    if (from < 0 || to < 0 || to >= list.length) return null
    const next = list.slice()
    next[from] = list[to]
    next[to] = list[from]
    return next
  }
  const order = swap(layout.order)
  if (order) return { ...layout, order }
  const hidden = swap(layout.hidden)
  return hidden ? { ...layout, hidden } : layout
}

/** Bar: right before the chevron. Drawer: at the end. Hidden: at the end of the hidden list. */
export const setControlPlacement = (
  layout: ControlLayout,
  id: ControlActionId,
  placement: ControlPlacement,
): ControlLayout => {
  if (placement === 'hidden') return moveControlItem(layout, id, 'hidden')
  if (placement === 'drawer') return moveControlItem(layout, id, 'order')
  return moveControlItem(layout, id, 'order', CHEVRON)
}

export const alternateModeOf = (layout: ControlLayout, id: ControlActionId): AlternateMode =>
  layout.alternate[id] ?? 'popup'

export const setAlternateMode = (
  layout: ControlLayout,
  id: ControlActionId,
  mode: AlternateMode,
): ControlLayout => {
  const alternate = { ...layout.alternate }
  if (mode === 'popup') {
    delete alternate[id]
  } else {
    alternate[id] = mode
  }
  return { ...layout, alternate }
}

export interface ControlButtonSlot {
  id: ControlActionId
  /** `alternate`: the separated right-click action of `id`. */
  kind: 'main' | 'alternate'
  /** Pops up its alternate on hover. Right click runs the alternate either way. */
  withAlternate: boolean
}

export interface ArrangedControlBar {
  pinned: ControlButtonSlot[]
  drawer: ControlButtonSlot[]
}

/** The buttons on each side of the chevron, separated alternates right after their action. */
export const arrangeControlBar = (layout: ControlLayout): ArrangedControlBar => {
  const toSlots = (id: ControlItemId): ControlButtonSlot[] => {
    if (id === CHEVRON) return []
    if (!ALTERNATE_ACTION_IDS.has(id)) return [{ id, kind: 'main', withAlternate: false }]
    const mode = alternateModeOf(layout, id)
    if (mode === 'separate') {
      return [
        { id, kind: 'main', withAlternate: false },
        { id, kind: 'alternate', withAlternate: false },
      ]
    }
    return [{ id, kind: 'main', withAlternate: mode === 'popup' }]
  }
  const chevron = layout.order.indexOf(CHEVRON)
  return {
    pinned: layout.order.slice(0, chevron).flatMap(toSlots),
    drawer: layout.order.slice(chevron + 1).flatMap(toSlots),
  }
}
