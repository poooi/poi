import type {
  Icon,
  IconDefinition,
  IconLookup,
  IconName,
  IconParams,
} from '@fortawesome/fontawesome-svg-core'

import { library } from '@fortawesome/fontawesome-svg-core'
import { faDiscord } from '@fortawesome/free-brands-svg-icons/faDiscord'
import { faGithub } from '@fortawesome/free-brands-svg-icons/faGithub'
import { faOdnoklassniki } from '@fortawesome/free-brands-svg-icons/faOdnoklassniki'
import { faQq } from '@fortawesome/free-brands-svg-icons/faQq'
import { faWeibo } from '@fortawesome/free-brands-svg-icons/faWeibo'
import { faCircleDot as farCircleDot } from '@fortawesome/free-regular-svg-icons/faCircleDot'
import { faCompass as farCompass } from '@fortawesome/free-regular-svg-icons/faCompass'
import { faFaceSmile as farFaceSmile } from '@fortawesome/free-regular-svg-icons/faFaceSmile'
import { faFileAudio as farFileAudio } from '@fortawesome/free-regular-svg-icons/faFileAudio'
import { faImage as farImage } from '@fortawesome/free-regular-svg-icons/faImage'
import { faSquareCheck as farSquareCheck } from '@fortawesome/free-regular-svg-icons/faSquareCheck'
import { faTrashAlt as farTrashAlt } from '@fortawesome/free-regular-svg-icons/faTrashAlt'
import { faAnchor } from '@fortawesome/free-solid-svg-icons/faAnchor'
import { faAngleLeft } from '@fortawesome/free-solid-svg-icons/faAngleLeft'
import { faAngleRight } from '@fortawesome/free-solid-svg-icons/faAngleRight'
import { faAnglesUp } from '@fortawesome/free-solid-svg-icons/faAnglesUp'
import { faAngleUp } from '@fortawesome/free-solid-svg-icons/faAngleUp'
import { faArrowRight } from '@fortawesome/free-solid-svg-icons/faArrowRight'
import { faArrowsRotate } from '@fortawesome/free-solid-svg-icons/faArrowsRotate'
import { faBan } from '@fortawesome/free-solid-svg-icons/faBan'
import { faBars } from '@fortawesome/free-solid-svg-icons/faBars'
import { faBath } from '@fortawesome/free-solid-svg-icons/faBath'
import { faBatteryThreeQuarters } from '@fortawesome/free-solid-svg-icons/faBatteryThreeQuarters'
import { faBook } from '@fortawesome/free-solid-svg-icons/faBook'
import { faBookmark } from '@fortawesome/free-solid-svg-icons/faBookmark'
import { faCalculator } from '@fortawesome/free-solid-svg-icons/faCalculator'
import { faCalendarDays } from '@fortawesome/free-solid-svg-icons/faCalendarDays'
import { faChartPie } from '@fortawesome/free-solid-svg-icons/faChartPie'
import { faCircleDot } from '@fortawesome/free-solid-svg-icons/faCircleDot'
import { faCircleInfo } from '@fortawesome/free-solid-svg-icons/faCircleInfo'
import { faCloudArrowDown } from '@fortawesome/free-solid-svg-icons/faCloudArrowDown'
import { faDatabase } from '@fortawesome/free-solid-svg-icons/faDatabase'
import { faDownload } from '@fortawesome/free-solid-svg-icons/faDownload'
import { faEllipsis } from '@fortawesome/free-solid-svg-icons/faEllipsis'
import { faFileLines } from '@fortawesome/free-solid-svg-icons/faFileLines'
import { faFill } from '@fortawesome/free-solid-svg-icons/faFill'
import { faFolderOpen } from '@fortawesome/free-solid-svg-icons/faFolderOpen'
import { faGamepad } from '@fortawesome/free-solid-svg-icons/faGamepad'
import { faGear } from '@fortawesome/free-solid-svg-icons/faGear'
import { faHeart } from '@fortawesome/free-solid-svg-icons/faHeart'
import { faHouse } from '@fortawesome/free-solid-svg-icons/faHouse'
import { faInbox } from '@fortawesome/free-solid-svg-icons/faInbox'
import { faIndent } from '@fortawesome/free-solid-svg-icons/faIndent'
import { faIndustry } from '@fortawesome/free-solid-svg-icons/faIndustry'
import { faLanguage } from '@fortawesome/free-solid-svg-icons/faLanguage'
import { faLink } from '@fortawesome/free-solid-svg-icons/faLink'
import { faLock } from '@fortawesome/free-solid-svg-icons/faLock'
import { faMicrophone } from '@fortawesome/free-solid-svg-icons/faMicrophone'
import { faPause } from '@fortawesome/free-solid-svg-icons/faPause'
import { faPlaneDeparture } from '@fortawesome/free-solid-svg-icons/faPlaneDeparture'
import { faPlay } from '@fortawesome/free-solid-svg-icons/faPlay'
import { faPuzzlePiece } from '@fortawesome/free-solid-svg-icons/faPuzzlePiece'
import { faQuestion } from '@fortawesome/free-solid-svg-icons/faQuestion'
import { faQuestionCircle } from '@fortawesome/free-solid-svg-icons/faQuestionCircle'
import { faReply } from '@fortawesome/free-solid-svg-icons/faReply'
import { faRightLeft } from '@fortawesome/free-solid-svg-icons/faRightLeft'
import { faRocket } from '@fortawesome/free-solid-svg-icons/faRocket'
import { faRotate } from '@fortawesome/free-solid-svg-icons/faRotate'
import { faShip } from '@fortawesome/free-solid-svg-icons/faShip'
import { faSitemap } from '@fortawesome/free-solid-svg-icons/faSitemap'
import { faSliders } from '@fortawesome/free-solid-svg-icons/faSliders'
import { faSpinner } from '@fortawesome/free-solid-svg-icons/faSpinner'
import { faStar } from '@fortawesome/free-solid-svg-icons/faStar'
import { faTableCellsLarge } from '@fortawesome/free-solid-svg-icons/faTableCellsLarge'
import { faTableList } from '@fortawesome/free-solid-svg-icons/faTableList'
import { faTag } from '@fortawesome/free-solid-svg-icons/faTag'
import { faTelevision } from '@fortawesome/free-solid-svg-icons/faTelevision'
import { faTrash } from '@fortawesome/free-solid-svg-icons/faTrash'
import { faTrashCan } from '@fortawesome/free-solid-svg-icons/faTrashCan'
import { faUser } from '@fortawesome/free-solid-svg-icons/faUser'
import { faWrench } from '@fortawesome/free-solid-svg-icons/faWrench'
import { faXmark } from '@fortawesome/free-solid-svg-icons/faXmark'
import '@skagami/react-fontawesome/inject'

/**
 * Icons poi itself renders. Every other FontAwesome icon is only pulled in when
 * a plugin (or a future poi component) actually asks for it.
 *
 * The subset is registered through the per-icon entry points, so startup never
 * loads any of the complete FontAwesome packs. The legacy names used by poi's
 * old <FontAwesome> call sites are resolved through the same aliases and v4
 * shims FontAwesome already ships (for example cog -> gear, times -> xmark,
 * trash-o -> far/trash-can).
 */
const CORE_ICONS: IconDefinition[] = [
  faAngleLeft,
  faAngleRight,
  faAngleUp,
  faAnglesUp,
  faArrowRight,
  faArrowsRotate,
  faBan,
  faBars,
  faBath,
  faBookmark,
  faCalendarDays,
  faCircleDot,
  faCloudArrowDown,
  faDatabase,
  faDownload,
  faEllipsis,
  faFileLines,
  faFill,
  faGamepad,
  faGear,
  faHouse,
  faInbox,
  faIndustry,
  faLink,
  faLock,
  faPause,
  faPlaneDeparture,
  faPlay,
  faPuzzlePiece,
  faQuestion,
  faQuestionCircle,
  faReply,
  faRightLeft,
  faRotate,
  faSitemap,
  faSliders,
  faSpinner,
  faStar,
  faTag,
  faTelevision,
  faTrash,
  faTrashCan,
  faUser,
  faWrench,
  faXmark,
  farCircleDot,
  farTrashAlt,
  faDiscord,
  faGithub,
  faQq,
  faWeibo,
  faAnchor,
  faBatteryThreeQuarters,
  faBook,
  faCalculator,
  faChartPie,
  faCircleInfo,
  faFolderOpen,
  faHeart,
  faIndent,
  faLanguage,
  faMicrophone,
  faRocket,
  faShip,
  faTableCellsLarge,
  faTableList,
  farCompass,
  farFaceSmile,
  farFileAudio,
  farImage,
  farSquareCheck,
  faOdnoklassniki,
]

library.add(...CORE_ICONS)

type IconTuple = IconDefinition['icon']
type PrefixDefinitions = Record<string, IconTuple>
type Definitions = Record<string, PrefixDefinitions>

type PackLoader = () => Record<string, unknown>

const PACK_LOADERS: Record<string, PackLoader> = {
  fas: () => require('@fortawesome/free-solid-svg-icons'),
  far: () => require('@fortawesome/free-regular-svg-icons'),
  fab: () => require('@fortawesome/free-brands-svg-icons'),
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

// library.definitions stores the icon tuple itself, not the IconDefinition wrapper.
const isDefinitions = (value: unknown): value is Definitions => isRecord(value)

const isIconDefinition = (value: unknown): value is IconDefinition =>
  typeof value === 'object' &&
  value !== null &&
  'prefix' in value &&
  typeof value.prefix === 'string' &&
  'iconName' in value &&
  typeof value.iconName === 'string' &&
  'icon' in value &&
  Array.isArray(value.icon)

const aliasesOf = (icon: IconDefinition): string[] =>
  Array.isArray(icon.icon[2])
    ? icon.icon[2].filter((alias): alias is string => typeof alias === 'string')
    : []

/**
 * Keep the canonical name but drop aliases that an existing registration owns.
 * A plugin overriding one alias (for example `coffee` on `mug-saucer`) must not
 * hide the pack's canonical name or its other aliases.
 */
const withoutReservedAliases = (
  icon: IconDefinition,
  reserved: ReadonlySet<string>,
): IconDefinition => {
  const aliases = icon.icon[2]
  if (!Array.isArray(aliases)) return icon

  const kept = aliases.filter((alias) => typeof alias !== 'string' || !reserved.has(alias))
  if (kept.length === aliases.length) return icon

  return { ...icon, icon: [icon.icon[0], icon.icon[1], kept, icon.icon[3], icon.icon[4]] }
}

/**
 * Drop only the names that are already registered. This is what keeps an
 * explicit plugin `library.add()` override in place when a lazy pack is loaded
 * later, while still adding the pack's non-overlapping names.
 */
const collectMissing = (
  prefix: string,
  registered: PrefixDefinitions,
  pack: Record<string, unknown>,
): Record<string, IconDefinition> => {
  const missing: Record<string, IconDefinition> = {}
  const reserved = new Set(Object.keys(registered))

  for (const value of Object.values(pack)) {
    if (!isIconDefinition(value) || value.prefix !== prefix) continue
    if (reserved.has(value.iconName) || missing[value.iconName]) continue

    const icon = withoutReservedAliases(value, reserved)
    missing[value.iconName] = icon
    reserved.add(icon.iconName)
    aliasesOf(icon).forEach((name) => reserved.add(name))
  }

  return missing
}

const installLazyPacks = (definitions: Definitions): (() => number) | undefined => {
  const loaded = new Set<string>()
  const loading = new Set<string>()
  let generation = 0

  const loadPack = (prefix: string): void => {
    if (loaded.has(prefix) || loading.has(prefix)) return

    const loader = PACK_LOADERS[prefix]
    if (!loader) return

    loading.add(prefix)
    try {
      const pack = loader()
      const missing = collectMissing(prefix, definitions[prefix] ?? {}, pack)
      if (Object.keys(missing).length > 0) {
        library.add(missing)
      }
      loaded.add(prefix)
      generation += 1
    } catch (error) {
      console.error(`[react-fontawesome] failed to load the ${prefix} icon pack`, error)
    } finally {
      loading.delete(prefix)
    }
  }

  const prefixProxy = (prefix: string): PrefixDefinitions => {
    if (!definitions[prefix]) definitions[prefix] = {}

    return new Proxy(definitions[prefix], {
      get(_target, property) {
        if (typeof property === 'string' && !(property in definitions[prefix])) {
          loadPack(prefix)
        }
        return Reflect.get(definitions[prefix], property, definitions[prefix])
      },
      has(_target, property) {
        return Reflect.has(definitions[prefix], property)
      },
      ownKeys() {
        return Reflect.ownKeys(definitions[prefix])
      },
      getOwnPropertyDescriptor(_target, property) {
        return Reflect.getOwnPropertyDescriptor(definitions[prefix], property)
      },
    })
  }

  const proxy = new Proxy(definitions, {
    get(target, property, receiver) {
      if (
        typeof property === 'string' &&
        Object.prototype.hasOwnProperty.call(PACK_LOADERS, property) &&
        !loaded.has(property)
      ) {
        return prefixProxy(property)
      }
      return Reflect.get(target, property, receiver)
    },
    set(target, property, value, receiver) {
      return Reflect.set(target, property, value, receiver)
    },
  })

  if (!Reflect.set(library, 'definitions', proxy)) return undefined
  if (Reflect.get(library, 'definitions') !== proxy) return undefined
  return () => generation
}

const registerEagerPacks = (): void => {
  library.add(
    require('@fortawesome/free-solid-svg-icons').fas,
    require('@fortawesome/free-regular-svg-icons').far,
    require('@fortawesome/free-brands-svg-icons').fab,
  )
}

type CoreIconInput = IconName | IconLookup
type CoreFindIconDefinition = (lookup: IconLookup) => IconDefinition | undefined
type CoreIcon = (icon: CoreIconInput, params?: IconParams) => Icon
type CoreModule = {
  findIconDefinition: CoreFindIconDefinition
  icon: CoreIcon
}

// A cold alias reaches the definitions proxy after core has already tried its
// private alias table, so the first lookup would return the alias name and a
// non-canonical SVG. Prime the same public call once, then repeat it with the
// original arguments so explicit IconDefinition values and masks are untouched.
const installAliasCanonicalization = (core: CoreModule, generation: () => number): boolean => {
  const originalFindIconDefinition = core.findIconDefinition
  const originalIcon = core.icon

  const findIconDefinition: CoreFindIconDefinition = (lookup) => {
    const before = generation()
    const first = originalFindIconDefinition(lookup)
    if (generation() === before) return first
    return originalFindIconDefinition(lookup) ?? first
  }

  const icon: CoreIcon = (value, params) => {
    const before = generation()
    const first = originalIcon(value, params)
    if (generation() === before) return first
    return originalIcon(value, params) ?? first
  }

  return (
    Reflect.set(core, 'findIconDefinition', findIconDefinition) && Reflect.set(core, 'icon', icon)
  )
}

const nodeCore: CoreModule | undefined =
  typeof require === 'function' ? require('@fortawesome/fontawesome-svg-core') : undefined

const definitions: unknown = Reflect.get(library, 'definitions')
const registeredSamples: Array<[string, IconDefinition]> = [
  ['fas', faStar],
  ['far', farTrashAlt],
  ['fab', faDiscord],
]
const hasCoreShape =
  isDefinitions(definitions) &&
  registeredSamples.every(([prefix, icon]) => {
    const map = definitions[prefix]
    return isRecord(map) && map[icon.iconName] === icon.icon
  })

if (!hasCoreShape) {
  // A future FontAwesome release might change the internal table. Fall back to
  // the old eager registration rather than breaking icon rendering.
  registerEagerPacks()
} else {
  const generation = installLazyPacks(definitions)
  if (!generation) {
    // Proxy installation is part of the contract; if the runtime refuses it,
    // use the same eager fallback instead of pretending lazy mode is active.
    registerEagerPacks()
  } else if (nodeCore && !installAliasCanonicalization(nodeCore, generation)) {
    // Without the alias-aware entry points a cold alias would render under its
    // alias name on first use. Prefer the proven eager behavior in that case.
    registerEagerPacks()
  }
}
