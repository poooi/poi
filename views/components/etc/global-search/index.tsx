import type { TFunction } from 'i18next'
import type { APIMstShip } from 'kcsapi/api_start2/getData/response'
import type { ConstState } from 'views/redux/const'
import type { RootState } from 'views/redux/reducer-factory'
import type {
  EquipEntry,
  EquipListMode,
  EquipListPosition,
  RemodelPosition,
  SelectorPosition,
  SelectorTables,
  ShipEntry,
  SlotTarget,
  ShipSortKey,
  ShipTagFilter,
} from 'views/utils/game-selector'

import {
  Button,
  ButtonGroup,
  InputGroup,
  Position,
  SegmentedControl,
  Tag,
  Tooltip,
} from '@blueprintjs/core'
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSelector } from 'react-redux'
import { PanelModal, usePanelModalState } from 'views/components/etc/panel-modal'
import { StatusLabel } from 'views/components/ship-parts/statuslabel'
import i18next from 'views/env-parts/i18next'
import {
  ALL_EQUIPS_CATEGORY,
  EXTRA_SLOT,
  airbasePositions,
  allShipTabIds,
  buildAirbaseList,
  buildEquipLists,
  buildRemodelList,
  buildRemodelPositions,
  buildShipList,
  canShipEquip,
  equipListPositions,
  shipFilterTabs,
  SHIP_SORT_KEY_NAMES,
  SHIP_SORT_KEYS,
  isEventActive,
  shipPositions,
} from 'views/utils/game-selector'
import { getShipLabelStatus, getStatusStyle, selectShipAvatarColor } from 'views/utils/game-utils'
import {
  constSelector,
  fcdShipTagColorSelector,
  fleetsSelector,
  inRepairShipsIdSelector,
  mapsSelector,
} from 'views/utils/selectors'

import {
  airbaseDeploymentSelector,
  equipEntriesSelector,
  selectorTablesSelector,
  shipEntriesSelector,
} from './entries'
import {
  isSearchMode,
  searchEventEmitter,
  type EquipScope,
  type SearchMode,
  type SearchOpenEvent,
} from './event'
import { FilterSelect } from './filter-select'
import { createShipSearchIndex, matchShip, queryForms } from './ship-match'
import {
  Empty,
  PillControl,
  FilterRow,
  ListModeTagEl,
  Meta,
  Name,
  PillIcon,
  PositionTagEl,
  Results,
  ResultRow,
  RowALevel,
  RowAvatar,
  RowIcon,
  ShipTile,
  TileGradient,
  TileFormTag,
  TileHP,
  TileLevel,
  TileName,
  TileStatusLabel,
  ScopeBar,
  SearchField,
  SearchRow,
  TabButton,
} from './styles'
import { TranslatorSearchHint } from './translator-hint'
import { useSearchHotkey } from './use-search-hotkey'

/** Cap the rendered rows: the list is a lookup aid, not a browsable roster. */
const MAX_RESULTS = 60

/**
 * Render code passes the `t` from `useTranslation`, which is replaced when the
 * language or the loaded bundles change. Reading the i18next singleton instead
 * would let React Compiler cache the old text.
 */
const translateName = (t: TFunction, name: string | undefined): string =>
  name ? t(`resources:${name}`, { keySeparator: 'chiba' }) : ''

/**
 * A name in one locale, whatever poi's display language is.
 *
 * poi-plugin-translator declares `poiPlugin.id: "resources"`, so the plugin
 * manager loads its per-locale name files into poi's own i18next under that
 * namespace — for every locale, not just the active one. Asking for `en-US`
 * therefore works while poi is displaying Japanese. Without the plugin the
 * namespace is absent and i18next hands the key back, so this degrades to the
 * raw name.
 */
const translateNameIn = (lng: string, name: string | undefined): string =>
  name ? i18next.t(`resources:${name}`, { lng, keySeparator: 'chiba' }) : ''

/**
 * Names are also matched in English, Chinese and Korean whatever poi displays,
 * so 武藏, 塔什干 and 무사시 find 武蔵 and Ташкент: the translator plugin ships those
 * bundles, and loads every locale's file into the namespace.
 */
const NAME_LOCALES = ['en-US', 'zh-CN', 'zh-TW', 'ko-KR']

const nameTranslations = (name: string | undefined): string[] => [
  translateName(i18next.t, name),
  ...NAME_LOCALES.map((lng) => translateNameIn(lng, name)),
]

/**
 * Captions ported from the game's own UI. They live in poi's `main` namespace
 * keyed by the original Japanese — the `resources` namespace only covers game
 * master data (and only when poi-plugin-translator is installed), so leaning on
 * it left half these labels untranslated.
 */
const translateCaption = (t: TFunction, caption: string): string =>
  t(`main:${caption}`, { defaultValue: caption })

/**
 * Sort captions get their own prefix: the bare "Lv" would collide with poi's
 * existing `Lv` key ("Lv. {{level}}") and render as an empty level.
 */
const translateSortCaption = (t: TFunction, caption: string): string =>
  t(`main:Sort ${caption}`, { defaultValue: caption })

const matchesQuery = (query: string, ...candidates: (string | undefined)[]): boolean => {
  if (!query) return true
  const needle = query.toLowerCase()
  return candidates.some((candidate) => candidate?.toLowerCase().includes(needle))
}

/**
 * Equipment lookup: the raw name and its translations.
 * Ships have their own matcher in `./ship-match`, which also covers readings
 * and other forms of the same ship.
 */
const matchesName = (query: string, name: string | undefined): boolean =>
  matchesQuery(query, name, ...nameTranslations(name))

const PositionTag = ({ position }: { position: SelectorPosition | undefined }) => {
  const { t } = useTranslation('main')
  if (!position) return null
  return (
    <PositionTagEl minimal>
      {t('main:Page')} {position.page} · {t('main:Row')} {position.index}
    </PositionTagEl>
  )
}

/**
 * Which of the picker's two lists an item is in. The page and row next to it
 * count from that list's own first page, so the list has to be named for the
 * position to mean anything.
 */
const ListModeTag = ({ mode }: { mode: EquipListMode }) => {
  const { t } = useTranslation('main')
  return (
    <ListModeTagEl minimal intent={mode === 'unset' ? 'success' : 'warning'}>
      {mode === 'unset' ? t('main:Unequipped list') : t('main:Equipped list')}
    </ListModeTagEl>
  )
}

/**
 * Aircraft proficiency, drawn with the same chevron art the ship panel uses.
 * Only ranks 1-7 have a badge; 0 is unflown.
 */
const Proficiency = ({ alv }: { alv: number | undefined }) => {
  if (alv == null || alv < 1 || alv > 7) return null
  return (
    <RowALevel className="alv-img" src={`assets/svg/reconstructed/airplane/alv${alv}.svg`} alt="" />
  )
}

/**
 * Which in-game screen's roster the ship list mirrors. 編成 is the 艦船選択
 * picker this panel was built around; 改装 is the remodel screen, whose ship
 * list has neither filters nor a sort button — see `buildRemodelList`.
 */
type ShipScene = 'organize' | 'remodel'

/**
 * The same split on the equipment side: 装備 is the ship-equipment picker, 基地
 *航空隊 the land base squadron picker, which draws from the same inventory but
 * has its own tabs, its own ordering and a shorter page.
 */
type EquipScene = 'equip' | 'airbase'

interface Result<T> {
  entry: T
  position: SelectorPosition | undefined
}

/** A ship row is numbered by whichever screen's list it came from. */
interface ShipResult {
  entry: ShipEntry
  position: SelectorPosition | RemodelPosition | undefined
  /** Set when the ship matched only through another form in its remodel line. */
  via?: APIMstShip
}

/**
 * The 改装 picker's position, which is a fleet and a slot for anything in a
 * fleet and a page and row in the その他 tab for everything else.
 */
const RemodelPositionTag = ({ position }: { position: RemodelPosition | undefined }) => {
  const { t } = useTranslation('main')
  if (!position) return null
  if (position.kind === 'fleet') {
    return (
      <PositionTagEl minimal intent="primary">
        {t('main:Fleet')} {position.fleet} · {t('main:Row')} {position.index}
      </PositionTagEl>
    )
  }
  return (
    <PositionTagEl minimal $wide>
      {translateCaption(t, 'その他')} · {t('main:Page')} {position.page} · {t('main:Row')}{' '}
      {position.index}
    </PositionTagEl>
  )
}

/**
 * A ship result, laid out as the mini ship panel lays out its rows: the avatar
 * with the name and level stacked over it, then HP and the status label. The
 * search-only controls sit after the tile.
 */
const ShipResultRow = ({
  entry,
  position,
  enableAvatar,
  avatarType,
  shipTagColor,
  inRepair,
  onSearchEquips,
  active,
  via,
}: {
  entry: ShipEntry
  position: SelectorPosition | RemodelPosition | undefined
  via: APIMstShip | undefined
  enableAvatar: boolean
  avatarType: string
  shipTagColor: string[]
  inRepair: boolean
  onSearchEquips: (entry: ShipEntry) => void
  active: boolean
}) => {
  const { t } = useTranslation('main')
  const { ship, $ship } = entry
  const nowHp = ship.api_nowhp ?? 0
  const maxHp = ship.api_maxhp ?? 1
  // Escape only applies mid-sortie, which is not what this panel is for.
  const labelStatus = getShipLabelStatus(ship, $ship, inRepair, false)
  const labelStatusStyle = getStatusStyle(labelStatus)

  return (
    <ResultRow
      $active={active}
      aria-current={active ? 'true' : undefined}
      data-global-search-active={active ? 'true' : undefined}
    >
      <ShipTile $avatar={enableAvatar}>
        {enableAvatar && (
          <>
            <RowAvatar
              mstId={$ship.api_id}
              isDamaged={nowHp * 2 <= maxHp}
              useDefaultBG={false}
              useFixedWidth={false}
              height={38}
            />
            <TileGradient color={selectShipAvatarColor(ship, $ship, shipTagColor, avatarType)} />
          </>
        )}
        <TileName
          $avatar={enableAvatar}
          title={$ship.api_name}
          style={enableAvatar ? undefined : labelStatusStyle}
        >
          {translateName(t, $ship.api_name) || $ship.api_name}
        </TileName>
        <TileLevel $avatar={enableAvatar} style={enableAvatar ? undefined : labelStatusStyle}>
          {t('main:Lv', { level: ship.api_lv ?? 0 })}
        </TileLevel>
        {via && (
          <TileFormTag>
            <Tag minimal title={via.api_name}>
              {t('main:Other form of {{name}}', {
                name: translateName(t, via.api_name) || via.api_name,
              })}
            </Tag>
          </TileFormTag>
        )}
        <TileHP style={labelStatusStyle}>
          {nowHp} / {ship.api_maxhp ?? 0}
        </TileHP>
        <TileStatusLabel>
          <StatusLabel label={labelStatus} />
        </TileStatusLabel>
      </ShipTile>
      <Tooltip content={t('main:Search equipment for this ship')} position={Position.TOP}>
        <Button small minimal icon="search" onClick={() => onSearchEquips(entry)} />
      </Tooltip>
      {position && 'kind' in position ? (
        <RemodelPositionTag position={position} />
      ) : (
        <PositionTag position={position} />
      )}
    </ResultRow>
  )
}

/** The equipment row's 🔍: lists the roster ships that can carry this item. */
const SearchShipsButton = ({
  entry,
  onSearchShips,
}: {
  entry: EquipEntry
  onSearchShips: (entry: EquipEntry) => void
}) => {
  const { t } = useTranslation('main')
  return (
    <Tooltip content={t('main:Search ships that can equip this')} position={Position.TOP}>
      <Button small minimal icon="search" onClick={() => onSearchShips(entry)} />
    </Tooltip>
  )
}

interface EquipResult {
  entry: EquipEntry
  position: EquipListPosition | undefined
}

/**
 * Which slot a ship has to take the scoped equipment in: any normal slot, or
 * the ex-slot, which only ships that have opened it can offer.
 */
type ShipScopeSlot = 'any' | typeof EXTRA_SLOT

/**
 * Can this roster ship carry the scoped item, as the 🔍 on an equipment row
 * asks? The item itself is passed, not just its master id: the ex-slot accepts
 * some items only from a given improvement level.
 */
const shipTakesEquip = (
  entry: ShipEntry,
  equip: EquipEntry,
  slot: ShipScopeSlot,
  constState: ConstState,
  tables: SelectorTables,
): boolean => {
  if (slot === EXTRA_SLOT) {
    // 0 means the ex-slot was never opened; -1 is open and empty.
    if ((entry.ship.api_slot_ex ?? 0) === 0) return false
    return canShipEquip(entry.$ship.api_id, equip, constState, EXTRA_SLOT, tables)
  }
  return canShipEquip(entry.$ship.api_id, equip, constState, undefined, tables)
}

/** `null` is "any normal slot", which is the unscoped list the panel opens on. */
const parseSlot = (value: string): SlotTarget | null => {
  if (value === EXTRA_SLOT) return EXTRA_SLOT
  const slot = Number(value)
  return Number.isFinite(slot) && slot >= 0 ? slot : null
}

const slotValue = (slot: SlotTarget | null): string =>
  slot == null ? 'any' : slot === EXTRA_SLOT ? EXTRA_SLOT : String(slot)

const GlobalSearchPanel = ({
  mode,
  setMode,
  initialEquipScope,
  initialQuery,
  panelRef,
  onClose,
}: {
  mode: SearchMode
  setMode: (mode: SearchMode) => void
  /**
   * Scope to open with, when the panel was opened from a ship's context menu.
   * A later request remounts the panel rather than updating it, so this is
   * only ever read once per mount.
   */
  initialEquipScope?: EquipScope
  /** Text to open with; read once per mount, like the scope. */
  initialQuery?: string
  /** the modal panel the results scroll in */
  panelRef: React.RefObject<HTMLDivElement | null>
  /** Closes the search, for controls that take the user elsewhere. */
  onClose: () => void
}) => {
  const { t } = useTranslation('main')
  const [query, setQuery] = useState(initialQuery ?? '')
  const [tabs, setTabs] = useState<number[] | null>(null)
  const [tag, setTag] = useState<ShipTagFilter>('all')
  const [sortKey, setSortKey] = useState<ShipSortKey>(1)
  const [shipScene, setShipScene] = useState<ShipScene>('organize')
  const [equipCategory, setEquipCategory] = useState(ALL_EQUIPS_CATEGORY)
  const [equipScene, setEquipScene] = useState<EquipScene>('equip')
  const [airbaseTab, setAirbaseTab] = useState(0)
  const [equipScope, setEquipScope] = useState<EquipScope | null>(initialEquipScope ?? null)
  const [equipSlot, setEquipSlot] = useState<SlotTarget | null>(null)
  // The reverse of the equipment scope: ships that can carry one item.
  const [shipScope, setShipScope] = useState<EquipEntry | null>(null)
  const [shipScopeSlot, setShipScopeSlot] = useState<ShipScopeSlot>('any')
  // The highlighted row is stored by result identity rather than index: editing
  // the query or changing a filter can remove rows above it, and the highlight
  // should stay on the result the user can actually see (or disappear with it).
  const [activeKey, setActiveKey] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const shipEntries = useSelector(shipEntriesSelector)
  const equipEntries = useSelector(equipEntriesSelector)
  const constState = useSelector(constSelector)
  const maps = useSelector(mapsSelector)
  const tables = useSelector(selectorTablesSelector)
  const airbaseDeployments = useSelector(airbaseDeploymentSelector)
  const eventActive = isEventActive(maps)
  const enableAvatar = useSelector(
    (state: RootState): boolean => state.config?.poi?.appearance?.avatar ?? false,
  )
  const avatarType = useSelector(
    (state: RootState): string => state.config?.poi?.appearance?.avatarType ?? 'rarity',
  )
  const shipTagColor = useSelector(fcdShipTagColorSelector)
  const fleets = useSelector(fleetsSelector)
  const inRepairIds = useSelector(inRepairShipsIdSelector)
  const inRepair = useMemo(() => new Set(inRepairIds ?? []), [inRepairIds])

  // The tab set comes from the (possibly fcd-updated) table, so the initial
  // "everything on" state cannot be captured at mount time.
  const allTabIds = useMemo(() => allShipTabIds(tables), [tables])
  const activeTabs = tabs ?? allTabIds

  // Outside an event the game has no tag filter at all, so never leave a stale
  // tagged/untagged selection narrowing the list invisibly.
  const effectiveTag: ShipTagFilter = eventActive ? tag : 'all'

  // Roster ships carry no name of their own, so equipped-on labels resolve
  // through the master data already joined into the ship entries.
  const shipNames = useMemo(
    () => new Map(shipEntries.map(({ ship, $ship }) => [ship.api_id, $ship.api_name])),
    [shipEntries],
  )

  useEffect(() => {
    inputRef.current?.focus()
    inputRef.current?.select()
  }, [mode])

  // Ship names are matched in every translation the plugins have loaded, which
  // can change while the panel is open: rebuild the index when they do.
  const [translationsVersion, setTranslationsVersion] = useState(0)
  useEffect(() => {
    const bump = () => setTranslationsVersion((version) => version + 1)
    i18next.store.on('added', bump)
    i18next.on('languageChanged', bump)
    return () => {
      i18next.store.off('added', bump)
      i18next.off('languageChanged', bump)
    }
  }, [])
  const shipSearchKeys = useMemo(
    () => createShipSearchIndex(constState.$ships, nameTranslations),
    // translationsVersion is not read here, but a new one means new names.
    // eslint-disable-next-line react-hooks-js/exhaustive-deps
    [constState.$ships, translationsVersion],
  )
  const shipQueryForms = useMemo(() => queryForms(query), [query])

  // Positions must come from the *full* list under the current filter, since
  // that is what the in-game picker paginates; the query only hides rows.
  const remodelScene = mode === 'ship' && shipScene === 'remodel'

  const shipResults = useMemo((): ShipResult[] => {
    if (mode !== 'ship') return []
    // 改装 shows the whole roster in fleet order; none of the 編成 filters
    // exist on that screen, so none of them are consulted here either.
    const list = remodelScene
      ? buildRemodelList(shipEntries, fleets)
      : buildShipList(shipEntries, { tabs: activeTabs, tag: effectiveTag, sortKey }, tables)
    const positions: Map<number, SelectorPosition | RemodelPosition> = remodelScene
      ? buildRemodelPositions(shipEntries, fleets)
      : shipPositions(list)
    // Ships matching by their own name come first, in list order; ships found
    // only through another form of the same ship follow them.
    const direct: ShipResult[] = []
    const viaFamily: ShipResult[] = []
    for (const entry of list) {
      if (shipScope && !shipTakesEquip(entry, shipScope, shipScopeSlot, constState, tables)) {
        continue
      }
      const match = matchShip(shipSearchKeys(entry.$ship), shipQueryForms)
      if (!match) continue
      const position = positions.get(entry.ship.api_id)
      if (match.kind === 'direct') {
        direct.push({ entry, position })
        if (direct.length >= MAX_RESULTS) break
      } else if (viaFamily.length < MAX_RESULTS) {
        viaFamily.push({ entry, position, via: match.via })
      }
    }
    return [...direct, ...viaFamily].slice(0, MAX_RESULTS)
  }, [
    mode,
    remodelScene,
    shipEntries,
    fleets,
    activeTabs,
    effectiveTag,
    sortKey,
    tables,
    shipSearchKeys,
    shipQueryForms,
    shipScope,
    shipScopeSlot,
    constState,
  ])

  const airbaseScene = mode === 'equip' && equipScene === 'airbase'

  // The ex-slot picker has no category tabs in game, so the category filter is
  // pinned to 全装備 (and disabled) while the ex-slot is selected.
  const slotLocksCategory = equipScope != null && equipSlot === EXTRA_SLOT
  const effectiveCategory = slotLocksCategory ? ALL_EQUIPS_CATEGORY : equipCategory

  const equipResults = useMemo((): EquipResult[] => {
    if (mode !== 'equip' || airbaseScene) return []
    const lists = buildEquipLists(
      equipEntries,
      {
        category: effectiveCategory,
        forShipMstId: equipScope?.shipMstId,
        forShipMemId: equipScope?.shipMemId,
        slot: equipScope ? (equipSlot ?? undefined) : undefined,
      },
      constState,
      tables,
    )
    const positions = equipListPositions(lists)
    // Results span both lists; each row carries the list it was numbered in.
    const matched: EquipResult[] = []
    for (const entry of [...lists.unset, ...lists.set]) {
      const name = entry.$equip.api_name
      if (!matchesName(query, name)) continue
      matched.push({ entry, position: positions.get(entry.equip.api_id) })
      if (matched.length >= MAX_RESULTS) break
    }
    return matched
    // translationsVersion is not read here, but a new one means new names.
    // eslint-disable-next-line react-hooks-js/exhaustive-deps
  }, [
    mode,
    airbaseScene,
    equipEntries,
    effectiveCategory,
    equipScope,
    equipSlot,
    constState,
    query,
    tables,
    translationsVersion,
  ])

  const airbaseResults = useMemo((): Result<EquipEntry>[] => {
    if (!airbaseScene) return []
    const list = buildAirbaseList(equipEntries, { tab: airbaseTab }, tables)
    const positions = airbasePositions(list)
    const matched: Result<EquipEntry>[] = []
    for (const entry of list) {
      if (!matchesName(query, entry.$equip.api_name)) continue
      matched.push({ entry, position: positions.get(entry.equip.api_id) })
      if (matched.length >= MAX_RESULTS) break
    }
    return matched
    // translationsVersion is not read here, but a new one means new names.
    // eslint-disable-next-line react-hooks-js/exhaustive-deps
  }, [airbaseScene, equipEntries, airbaseTab, tables, query, translationsVersion])

  const toggleTab = useCallback(
    (id: number) =>
      setTabs((prev) => {
        const current = prev ?? allTabIds
        return current.includes(id) ? current.filter((x) => x !== id) : [...current, id]
      }),
    [allTabIds],
  )

  // Mirrors the game's 全艦艇 button: all on, unless all are already on.
  const toggleAllTabs = useCallback(
    () => setTabs((prev) => ((prev ?? allTabIds).length === allTabIds.length ? [] : allTabIds)),
    [allTabIds],
  )

  // A query written for one roster rarely means anything against the other,
  // so switching modes starts from a clean search box.
  const changeMode = useCallback(
    (next: string) => {
      if (!isSearchMode(next)) return
      setActiveKey(null)
      setQuery('')
      setMode(next)
    },
    [setMode],
  )

  const searchEquipsFor = useCallback((entry: ShipEntry) => {
    setActiveKey(null)
    setEquipScope({
      shipMstId: entry.$ship.api_id,
      shipMemId: entry.ship.api_id,
      name: entry.$ship.api_name,
      slots: entry.ship.api_slotnum ?? 0,
      // 0 means the ex-slot was never opened; -1 is open and empty.
      hasExtra: (entry.ship.api_slot_ex ?? 0) !== 0,
    })
    setEquipSlot(null)
    setEquipCategory(ALL_EQUIPS_CATEGORY)
    // A ship scope means the ship-equipment picker, never the land base.
    setEquipScene('equip')
    setQuery('')
    setMode('equip')
    // eslint-disable-next-line react-hooks-js/exhaustive-deps
  }, [])

  const searchShipsFor = useCallback((entry: EquipEntry) => {
    setActiveKey(null)
    setShipScope(entry)
    setShipScopeSlot('any')
    // Every ship that could carry it should be listed, so start from all tabs
    // and no event tag filter; the scene and sort are the user's and stay.
    setTabs(null)
    setTag('all')
    setQuery('')
    setMode('ship')
    // eslint-disable-next-line react-hooks-js/exhaustive-deps
  }, [])

  const results = mode === 'ship' ? shipResults : airbaseScene ? airbaseResults : equipResults
  const allTabsOn = activeTabs.length === allTabIds.length

  const resultKeys = useMemo((): string[] => {
    if (mode === 'ship') return shipResults.map(({ entry }) => `ship:${entry.ship.api_id}`)
    if (airbaseScene) return airbaseResults.map(({ entry }) => `equip:${entry.equip.api_id}`)
    return equipResults.map(({ entry }) => `equip:${entry.equip.api_id}`)
  }, [mode, airbaseScene, shipResults, equipResults, airbaseResults])

  const highlightedIndex = useMemo(
    () => (activeKey == null ? -1 : resultKeys.indexOf(activeKey)),
    [activeKey, resultKeys],
  )

  // The caret stays in the search box while the list is navigated, so keep the
  // highlighted row in view as the selection moves below the fold.
  useEffect(() => {
    if (highlightedIndex < 0) return
    panelRef.current
      ?.querySelector<HTMLElement>('[data-global-search-active="true"]')
      ?.scrollIntoView({ block: 'nearest' })
  }, [highlightedIndex, activeKey, panelRef])

  const moveHighlight = useCallback(
    (delta: number) => {
      if (resultKeys.length === 0) return
      const next =
        highlightedIndex < 0
          ? delta > 0
            ? 0
            : resultKeys.length - 1
          : (highlightedIndex + delta + resultKeys.length) % resultKeys.length
      setActiveKey(resultKeys[next] ?? null)
    },
    [highlightedIndex, resultKeys],
  )

  /**
   * Runs the highlighted row's own action, the same as its 🔍 button: a ship
   * row looks up its equipment, an equipment row the ships that can carry it.
   */
  const activateHighlighted = useCallback((): boolean => {
    if (highlightedIndex < 0) return false
    if (mode === 'ship') {
      const result = shipResults[highlightedIndex]
      if (!result) return false
      searchEquipsFor(result.entry)
      return true
    }
    const result = (airbaseScene ? airbaseResults : equipResults)[highlightedIndex]
    if (!result) return false
    searchShipsFor(result.entry)
    return true
  }, [
    highlightedIndex,
    mode,
    airbaseScene,
    searchEquipsFor,
    searchShipsFor,
    shipResults,
    equipResults,
    airbaseResults,
  ])

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    // The IME owns these keys while a candidate window is open. 229 is the legacy
    // signal Chromium still emits for the same state. Escape is PanelModal's.
    if (e.nativeEvent.isComposing || e.keyCode === 229) return

    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (resultKeys.length === 0) return
      e.preventDefault()
      moveHighlight(e.key === 'ArrowDown' ? 1 : -1)
      return
    }
    if (e.key === 'Enter' && activateHighlighted()) {
      e.preventDefault()
    }
  }

  return (
    <>
      <SearchRow>
        <SegmentedControl
          value={mode}
          onValueChange={changeMode}
          options={[
            { value: 'ship', label: t('main:Ships') },
            { value: 'equip', label: t('main:Equip') },
          ]}
          intent="primary"
        />
        <SearchField>
          <InputGroup
            inputRef={inputRef}
            fill
            leftIcon="search"
            placeholder={
              mode === 'ship'
                ? t('main:Search by name, reading or romaji')
                : t('main:Search by name or romaji')
            }
            value={query}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setQuery(e.target.value)}
            onKeyDown={handleSearchKeyDown}
            rightElement={
              query ? (
                <Tooltip content={t('main:Clear search')} position={Position.TOP}>
                  <Button
                    minimal
                    icon="small-cross"
                    onClick={() => {
                      setActiveKey(null)
                      setQuery('')
                      inputRef.current?.focus()
                    }}
                  />
                </Tooltip>
              ) : undefined
            }
          />
        </SearchField>
        {/* Sort and secondary filters sit with the search box; the tab strip
            below is too wide to share this row. */}
        {mode === 'ship' && (
          <>
            {/* The picker cycles its sort key; the menu just makes the
                available keys visible instead of hiding them behind clicks. */}
            <FilterSelect
              value={sortKey}
              onSelect={setSortKey}
              disabled={remodelScene}
              title={remodelScene ? t('main:The remodel screen has no sort') : undefined}
              width="7em"
              options={SHIP_SORT_KEYS.map((key) => ({
                value: key,
                label: translateSortCaption(t, SHIP_SORT_KEY_NAMES[key]),
              }))}
            />
            {/* The game only offers the sortie-tag filter while an event runs */}
            <FilterSelect
              value={tag}
              onSelect={setTag}
              disabled={!eventActive || remodelScene}
              width="7em"
              title={
                remodelScene
                  ? t('main:The remodel screen has no tag filter')
                  : eventActive
                    ? undefined
                    : t('main:Available during events only')
              }
              options={[
                { value: 'all' as ShipTagFilter, label: t('main:All ships') },
                { value: 'tagged' as ShipTagFilter, label: t('main:Tagged') },
                { value: 'untagged' as ShipTagFilter, label: t('main:Untagged') },
              ]}
            />
          </>
        )}
        {mode === 'equip' && (
          <FilterSelect
            value={effectiveCategory}
            onSelect={setEquipCategory}
            disabled={slotLocksCategory || airbaseScene}
            title={
              airbaseScene
                ? t('main:The land base has its own tabs')
                : slotLocksCategory
                  ? t('main:The ex-slot lists every equipment')
                  : undefined
            }
            width="13em"
            options={tables.equipFilterCategories.map((category) => ({
              value: category.id,
              label: translateCaption(t, category.name),
              icon: category.icon,
            }))}
          />
        )}
      </SearchRow>

      {mode === 'ship' && (
        <FilterRow>
          {/* 改装 has no type tabs, no tag filter and no sort button, so the
              rest of the ship controls go dead while it is selected. */}
          <PillControl
            value={shipScene}
            onValueChange={(next) => setShipScene(next === 'remodel' ? 'remodel' : 'organize')}
            options={[
              { value: 'organize', label: translateCaption(t, '編成') },
              { value: 'remodel', label: translateCaption(t, '改装') },
            ]}
            intent="primary"
            size="small"
          />
          <ButtonGroup>
            {shipFilterTabs(tables).map((tab) => (
              <TabButton
                key={tab.id}
                small
                disabled={remodelScene}
                $selected={!remodelScene && activeTabs.includes(tab.id)}
                onClick={() => toggleTab(tab.id)}
              >
                {translateCaption(t, tab.name)}
              </TabButton>
            ))}
          </ButtonGroup>
          <TabButton
            small
            disabled={remodelScene}
            $selected={!remodelScene && allTabsOn}
            onClick={toggleAllTabs}
          >
            {translateCaption(t, '全艦艇')}
          </TabButton>
          <Tag minimal>{t('main:{{count}} shown', { count: results.length })}</Tag>
        </FilterRow>
      )}

      {/* The ex-slot takes far fewer items than a normal slot, and only on
          ships that have opened it, so it gets its own choice. */}
      {mode === 'ship' && shipScope && (
        <ScopeBar>
          <span title={shipScope.$equip.api_name}>
            {t('main:Ships that can equip {{name}}', {
              name: translateName(t, shipScope.$equip.api_name) || shipScope.$equip.api_name,
            })}
            {/* Ex-slot eligibility can depend on the level, so name the copy. */}
            {(shipScope.equip.api_level ?? 0) > 0 && ` ★+${shipScope.equip.api_level}`}
          </span>
          <SegmentedControl
            value={shipScopeSlot}
            onValueChange={(next) => setShipScopeSlot(next === EXTRA_SLOT ? EXTRA_SLOT : 'any')}
            options={[
              { value: 'any', label: t('main:Any slot') },
              { value: EXTRA_SLOT, label: t('main:Ex') },
            ]}
            intent="primary"
            size="small"
          />
          <Button
            small
            minimal
            icon="cross"
            onClick={() => {
              setShipScope(null)
              setShipScopeSlot('any')
            }}
          >
            {t('main:Clear')}
          </Button>
        </ScopeBar>
      )}

      {/* A few ships bar particular equipment from particular slots, and the
          ex-slot has rules of its own, so the list is only exact once a slot is
          named. "Any" keeps the whole-ship view the scope opens on. */}
      {mode === 'equip' && !airbaseScene && equipScope && (
        <ScopeBar>
          <span>
            {t('main:Equippable by {{name}}', {
              name: translateName(t, equipScope.name) || equipScope.name,
            })}
          </span>
          <SegmentedControl
            value={slotValue(equipSlot)}
            onValueChange={(next) => setEquipSlot(parseSlot(next))}
            options={[
              { value: 'any', label: t('main:Any slot') },
              ...Array.from({ length: equipScope.slots }, (_, slot) => ({
                value: String(slot),
                label: String(slot + 1),
              })),
              ...(equipScope.hasExtra ? [{ value: EXTRA_SLOT, label: t('main:Ex') }] : []),
            ]}
            intent="primary"
            size="small"
          />
          <Button
            small
            minimal
            icon="cross"
            onClick={() => {
              setEquipScope(null)
              setEquipSlot(null)
            }}
          >
            {t('main:Clear')}
          </Button>
          <Tag minimal>{t('main:{{count}} shown', { count: results.length })}</Tag>
        </ScopeBar>
      )}

      {mode === 'equip' && (airbaseScene || !equipScope) && (
        <FilterRow>
          {/* 装備 and 基地航空隊 draw from the same inventory but are separate
              screens in game, with their own tabs and their own ordering. */}
          <PillControl
            value={equipScene}
            onValueChange={(next) => setEquipScene(next === 'airbase' ? 'airbase' : 'equip')}
            options={[
              { value: 'equip', label: translateCaption(t, '装備') },
              { value: 'airbase', label: translateCaption(t, '基地航空隊') },
            ]}
            intent="primary"
            size="small"
          />
          {/* One tab at a time, as in game — a radio group rather than the ship
              strip's independent toggles. */}
          {airbaseScene && (
            <PillControl
              value={String(airbaseTab)}
              onValueChange={(next) => {
                const id = Number(next)
                if (Number.isFinite(id)) setAirbaseTab(id)
              }}
              options={tables.airbaseFilterTabs.map((tab) => ({
                value: String(tab.id),
                label: translateCaption(t, tab.name),
                icon: <PillIcon slotitemId={tab.icon} alt="" />,
              }))}
              intent="primary"
              size="small"
            />
          )}
          <Tag minimal>{t('main:{{count}} shown', { count: results.length })}</Tag>
        </FilterRow>
      )}

      <TranslatorSearchHint onNavigate={onClose} />

      <Results>
        {results.length === 0 ? (
          <Empty>{t('main:No matching entry')}</Empty>
        ) : mode === 'ship' ? (
          shipResults.map(({ entry, position, via }, index) => (
            <ShipResultRow
              key={entry.ship.api_id}
              entry={entry}
              position={position}
              enableAvatar={enableAvatar}
              avatarType={avatarType}
              shipTagColor={shipTagColor}
              inRepair={inRepair.has(entry.ship.api_id)}
              onSearchEquips={searchEquipsFor}
              active={index === highlightedIndex}
              via={via}
            />
          ))
        ) : !airbaseScene ? (
          equipResults.map(({ entry, position }, index) => (
            <ResultRow
              key={entry.equip.api_id}
              $active={index === highlightedIndex}
              aria-current={index === highlightedIndex ? 'true' : undefined}
              data-global-search-active={index === highlightedIndex ? 'true' : undefined}
            >
              <RowIcon slotitemId={entry.$equip.api_type?.[3]} alt="" />
              <Name title={entry.$equip.api_name}>
                {translateName(t, entry.$equip.api_name) || entry.$equip.api_name}
                {(entry.equip.api_level ?? 0) > 0 && ` ★+${entry.equip.api_level}`}
              </Name>
              <Proficiency alv={entry.equip.api_alv} />
              <Meta>
                {entry.equippedOn
                  ? translateName(t, shipNames.get(entry.equippedOn)) || t('main:Equipped')
                  : t('main:In stock')}
              </Meta>
              <SearchShipsButton entry={entry} onSearchShips={searchShipsFor} />
              {position && <ListModeTag mode={position.mode} />}
              <PositionTag position={position} />
            </ResultRow>
          ))
        ) : (
          airbaseResults.map(({ entry, position }, index) => {
            const deployment = airbaseDeployments.get(entry.equip.api_id)
            return (
              <ResultRow
                key={entry.equip.api_id}
                $active={index === highlightedIndex}
                aria-current={index === highlightedIndex ? 'true' : undefined}
                data-global-search-active={index === highlightedIndex ? 'true' : undefined}
              >
                <RowIcon slotitemId={entry.$equip.api_type?.[3]} alt="" />
                <Name title={entry.$equip.api_name}>
                  {translateName(t, entry.$equip.api_name) || entry.$equip.api_name}
                  {(entry.equip.api_level ?? 0) > 0 && ` ★+${entry.equip.api_level}`}
                </Name>
                <Proficiency alv={entry.equip.api_alv} />
                <Meta>
                  {deployment
                    ? `${deployment.baseName} · ${t('main:Squadron')} ${deployment.squadron}`
                    : t('main:In stock')}
                </Meta>
                <SearchShipsButton entry={entry} onSearchShips={searchShipsFor} />
                <PositionTag position={position} />
              </ResultRow>
            )
          })
        )}
      </Results>
    </>
  )
}

/**
 * Search overlay for the ship / equipment roster. Mounted once at the poi-app
 * root so it is reachable from anywhere; `PanelModal` scopes it to the poi-app
 * area so it never covers the game view.
 */
export const GlobalSearch = () => {
  const modal = usePanelModalState()
  const { isOpen, open, close } = modal
  const [mode, setMode] = useState<SearchMode>('ship')
  // Keyed by an ever-increasing serial, bumped on every open: the panel
  // remounts, so its category and slot start clean and the scope and query are
  // read straight out of the request — no effect needed to reset any of it, and a
  // scoped session cannot leak into the next plain one.
  const [request, setRequest] = useState<{
    serial: number
    scope?: EquipScope
    query?: string
  }>({ serial: 0 })
  const panelRef = useRef<HTMLDivElement>(null)
  const accelerator = useSelector(
    (state: RootState) => state.config?.poi?.shortcut?.search ?? 'CmdOrCtrl+F',
  )

  const handleOpen = useCallback(
    (event: SearchOpenEvent) => {
      // event.mode is typed as SearchMode, but the emitter is reachable from
      // untyped plugin code, so a stale 'airbase' (or any other string) has to
      // be rejected here rather than trusted — same guard changeMode applies to
      // the segmented control's own onValueChange.
      if (event.mode && isSearchMode(event.mode)) setMode(event.mode)
      const { scope, query } = event
      setRequest((prev) => ({ serial: prev.serial + 1, scope, query }))
      open()
    },
    [open],
  )

  useSearchHotkey(accelerator, () => (isOpen ? close() : handleOpen({})))

  useEffect(() => {
    const disposable = searchEventEmitter.on(handleOpen)
    return () => disposable.dispose()
  }, [handleOpen])

  return (
    <PanelModal modal={modal} className="global-search-backdrop" panelRef={panelRef}>
      <GlobalSearchPanel
        key={request.serial}
        mode={mode}
        setMode={setMode}
        initialEquipScope={request.scope}
        initialQuery={request.query}
        panelRef={panelRef}
        onClose={close}
      />
    </PanelModal>
  )
}
