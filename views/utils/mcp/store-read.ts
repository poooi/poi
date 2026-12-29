import type {
  McpStoreRead,
  McpStoreReadArgs,
  McpStoreSection,
  McpStoreShape,
} from 'lib/mcp-bridge-contract'

/**
 * Generic, paged reads of a store subtree (`info` or `const`) for the MCP data tools. A path
 * picks a subtree; a collection (a list, or a map whose entries are all objects) comes back a
 * page at a time, anything else whole, with large collections inside it left as pointers.
 */

export const STORE_READ_DEFAULT_LIMIT = 50
export const STORE_READ_MAX_LIMIT = 500
/** Collections this large inside a returned object are replaced by a pointer to their path. */
const INLINE_COLLECTION_MAX = 50
/** Most characters of JSON one read may return. */
export const STORE_READ_MAX_CHARS = 1_000_000

const FORBIDDEN_SEGMENTS = new Set(['__proto__', 'constructor', 'prototype'])

type Container = Record<string, unknown> | unknown[]

const isContainer = (value: unknown): value is Container =>
  typeof value === 'object' && value !== null

const isRecord = (value: unknown): value is Record<string, unknown> =>
  isContainer(value) && !Array.isArray(value)

const ID_KEY = /^\d+$/

/**
 * What comes back a page at a time: a list of objects, or a map of objects keyed by id (how poi
 * stores ships, equipment and master data). Lists of numbers and named groups stay whole.
 */
const isCollection = (value: unknown): value is Container => {
  if (Array.isArray(value)) return value.length > 0 && value.every(isContainer)
  if (!isRecord(value)) return false
  const entries = Object.entries(value)
  return entries.length > 0 && entries.every(([key, item]) => ID_KEY.test(key) && isContainer(item))
}

const shapeOf = (value: unknown): McpStoreShape => {
  if (Array.isArray(value)) return 'list'
  if (isCollection(value)) return 'map'
  if (isRecord(value)) return 'object'
  return 'value'
}

const sizeOf = (value: unknown): number | null =>
  isContainer(value) ? Object.keys(value).length : null

const child = (value: unknown, key: string): { found: boolean; value?: unknown } => {
  if (FORBIDDEN_SEGMENTS.has(key) || !isContainer(value) || !Object.hasOwn(value, key)) {
    return { found: false }
  }
  // A list's own "length" is not data.
  if (Array.isArray(value) && !/^\d+$/.test(key)) return { found: false }
  return { found: true, value: Reflect.get(value, key) }
}

const resolve = (root: unknown, path: string[]): unknown => {
  let current = root
  for (const [index, segment] of path.entries()) {
    let next = child(current, segment)
    // At the top of the master data the "$" may be left out: "ships" is "$ships".
    if (!next.found && index === 0) next = child(current, `$${segment}`)
    if (!next.found) {
      const where = path.slice(0, index).join('.') || 'the top'
      const keys = isContainer(current) ? Object.keys(current) : []
      const hint = keys.length > 0 && keys.length <= 40 ? ` Keys there: ${keys.join(', ')}.` : ''
      throw new Error(`Nothing at "${segment}" under ${where}.${hint}`)
    }
    current = next.value
  }
  return current
}

/** The value, with collections over the inline limit replaced by pointers to their path. */
const inline = (value: unknown, path: string[]): unknown => {
  if (!isContainer(value)) return value
  if (isCollection(value) && Object.keys(value).length > INLINE_COLLECTION_MAX) {
    return { $collection: path.join('.'), shape: shapeOf(value), size: sizeOf(value) }
  }
  if (Array.isArray(value)) return value.map((item, i) => inline(item, [...path, String(i)]))
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [key, inline(item, [...path, key])]),
  )
}

const pickFields = (item: unknown, fields: string[] | undefined): unknown => {
  if (!fields || fields.length === 0 || !isRecord(item)) return item
  return Object.fromEntries(fields.filter((f) => Object.hasOwn(item, f)).map((f) => [f, item[f]]))
}

const KCSAPI_NAME_FIELDS = ['api_name', 'api_yomi', 'api_title']

const matchesSearch = (item: unknown, needle: string, fields: string[] | undefined): boolean => {
  if (!isRecord(item)) return false
  return (fields ?? Object.keys(item)).some((field) => {
    const text = item[field]
    return typeof text === 'string' && text.toLowerCase().includes(needle)
  })
}

const clampInt = (value: number | undefined, fallback: number, min: number, max: number) =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, Math.trunc(value)))
    : fallback

const splitPath = (path: string | undefined): string[] =>
  (path ?? '')
    .split('.')
    .map((segment) => segment.trim())
    .filter((segment) => segment.length > 0)

const listSections = (root: unknown): McpStoreSection[] =>
  isContainer(root)
    ? Object.entries(root).map(([name, value]) => ({
        name,
        shape: shapeOf(value),
        size: sizeOf(value),
      }))
    : []

export const readStore = (
  root: unknown,
  args: McpStoreReadArgs = {},
  /** False before the game first loads, when the store holds only its empty initial state. */
  loaded = true,
): McpStoreRead => {
  const path = splitPath(args.path)
  if (path.length > 0 && !loaded) {
    throw new Error('poi has no data here yet: the game has not been loaded since poi started.')
  }
  if (path.length === 0) return { kind: 'sections', path: '', sections: listSections(root) }
  return withinLimit(buildRead(root, path, args, KCSAPI_NAME_FIELDS))
}

/**
 * Read data that is not a store: without a path it answers with the data itself instead of a
 * list of sections, and `search` looks at every text field of an item.
 */
export const readValue = (root: unknown, args: McpStoreReadArgs = {}): McpStoreRead =>
  withinLimit(buildRead(root, splitPath(args.path), args, undefined))

const withinLimit = (result: McpStoreRead): McpStoreRead => {
  const size = JSON.stringify(result).length
  if (size > STORE_READ_MAX_CHARS) {
    throw new Error(
      `The answer would be ${size} characters, over the ${STORE_READ_MAX_CHARS} limit. ` +
        'Ask for fewer items with "limit", fewer "fields", or a deeper "path".',
    )
  }
  return result
}

const buildRead = (
  root: unknown,
  path: string[],
  args: McpStoreReadArgs,
  searchFields: string[] | undefined,
): McpStoreRead => {
  const target = resolve(root, path)
  const pathText = path.join('.')
  if (!isCollection(target)) {
    return { kind: 'value', path: pathText, shape: shapeOf(target), value: inline(target, path) }
  }

  let entries = Object.entries(target)
  if (args.ids && args.ids.length > 0) {
    const wanted = new Set(args.ids.map(String))
    entries = entries.filter(([key]) => wanted.has(key))
  }
  const needle = args.search?.trim().toLowerCase()
  if (needle) entries = entries.filter(([, item]) => matchesSearch(item, needle, searchFields))

  const offset = clampInt(args.offset, 0, 0, Number.MAX_SAFE_INTEGER)
  const limit = clampInt(args.limit, STORE_READ_DEFAULT_LIMIT, 1, STORE_READ_MAX_LIMIT)
  const page = entries.slice(offset, offset + limit)
  const next = offset + page.length
  return {
    kind: 'collection',
    path: pathText,
    shape: shapeOf(target),
    total: entries.length,
    offset,
    nextOffset: next < entries.length ? next : null,
    items: Object.fromEntries(
      page.map(([key, item]) => [key, inline(pickFields(item, args.fields), [...path, key])]),
    ),
  }
}

const isStringList = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string')

/** Narrows arguments that crossed IPC; anything malformed is dropped rather than trusted. */
export const toStoreReadArgs = (value: unknown): McpStoreReadArgs => {
  if (!isRecord(value)) return {}
  const ids = Array.isArray(value.ids)
    ? value.ids.flatMap((id) =>
        typeof id === 'string' || typeof id === 'number' ? [String(id)] : [],
      )
    : undefined
  return {
    path: typeof value.path === 'string' ? value.path : undefined,
    ids,
    fields: isStringList(value.fields) ? value.fields : undefined,
    search: typeof value.search === 'string' ? value.search : undefined,
    offset: typeof value.offset === 'number' ? value.offset : undefined,
    limit: typeof value.limit === 'number' ? value.limit : undefined,
  }
}
