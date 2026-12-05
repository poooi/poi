import type { FcdValue } from 'views/redux/fcd'

import BluebirdPromise from 'bluebird'
import fs from 'fs-extra'
import { globSync } from 'glob'
import _, { get } from 'lodash'
import fetch from 'node-fetch'
import { basename, join } from 'path'
import { ROOT } from 'views/env'
import { createUpdateFCDAction, createWctfDbUpdateAction } from 'views/redux/actions/app'
import { installPackage, getNpmConfig } from 'views/services/plugin-manager/npm-utils'

/**
 * FCD / WctfDB data refresh.
 *
 * These used to run as `useEffect`s in Settings → About. Settings is now mounted
 * on first visit, so the logic lives here and is driven both by the startup
 * service (which keeps the automatic update working even when Settings is never
 * opened) and by the About panel's manual buttons.
 */

declare const APPDATA_PATH: string

const FCD_SERVERS = [
  'https://update.poi.moe/fcd/',
  'https://raw.githubusercontent.com/poooi/poi/master/assets/data/fcd/',
  'https://fastly.poi.moe/fcd/',
  'https://cdn.jsdelivr.net/gh/poooi/poi@master/assets/data/fcd/',
]

const WCTF_PACKAGE_NAME = 'whocallsthefleet-database'
const WCTF_DB_ROOT = join(APPDATA_PATH, 'wctf-db')
const WCTF_DB_META_PATH = join(WCTF_DB_ROOT, 'node_modules', WCTF_PACKAGE_NAME, 'package.json')
const WCTF_DB_FILE_PATH = join(WCTF_DB_ROOT, 'node_modules', WCTF_PACKAGE_NAME, 'db')

const WCTF_DB_KEY: Record<string, string> = {
  arsenal_all: 'id',
  arsenal_weekday: 'weekday',
  item_type_collections: 'id',
  item_types: 'id',
  items: 'id',
  ship_classes: 'id',
  ship_type_collections: 'id',
  ship_types: 'id',
  ships: 'id',
  ship_namesuffix: 'id',
}

export const FCD_DEFAULT_VERSION = '1970/01/01/01'

export interface FetchResponse {
  ok: boolean
  json: () => Promise<unknown>
}

export type FetchLike = (url: string, options?: unknown) => Promise<FetchResponse>

export type FcdDispatch = (action: ReturnType<typeof createUpdateFCDAction>) => unknown
export type WctfDispatch = (action: ReturnType<typeof createWctfDbUpdateAction>) => unknown

export interface FcdUpdateOptions {
  fetchImpl?: FetchLike
  /** snapshot of `state.fcd.version`, read once per refresh */
  version?: Record<string, string>
  /** mode used only in the log lines */
  cacheMode?: string
}

export interface WctfUpdateOptions {
  fetchImpl?: FetchLike
  /** version carried by `state.wctf` */
  version?: string
  force?: boolean
}

const defaultFetchOption = {
  method: 'GET',
  cache: 'default',
  headers: {
    'Cache-Control': 'max-age=0',
  },
}

const defaultFetch: FetchLike = (url, options) =>
  // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
  fetch(url, options as Parameters<typeof fetch>[1]) as unknown as Promise<FetchResponse>

const fetchJSON = async <T>(fetchImpl: FetchLike, url: string): Promise<T | undefined> => {
  const res = await fetchImpl(url, defaultFetchOption).catch(() => undefined)
  if (!res?.ok) return undefined
  // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
  return (await res.json()) as T
}

const fetchLocalFcd = (dispatch: FcdDispatch, version: Record<string, string>): void => {
  const localFileList = globSync(`${ROOT}/assets/data/fcd/*`, { windowsPathsNoEscape: true })
  for (const file of localFileList) {
    if (!file.includes('meta.json')) {
      // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
      const data = require(file) as FcdValue
      const dataVersion = data?.meta?.version
      const name = data?.meta?.name
      if (name && dataVersion) {
        const localVersion = version[name] ?? FCD_DEFAULT_VERSION
        if (dataVersion > localVersion) {
          dispatch(createUpdateFCDAction(data))
        }
      }
    }
  }
}

/**
 * Layer the bundled fcd payloads and then fetch `meta.json` from each mirror,
 * dispatching `@@updateFCD` for anything newer than `version`.
 */
export async function updateFcd(
  dispatch: FcdDispatch,
  { fetchImpl = defaultFetch, version = {}, cacheMode = 'default' }: FcdUpdateOptions = {},
): Promise<void> {
  fetchLocalFcd(dispatch, version)

  for (const server of FCD_SERVERS) {
    let flag = true
    const fileList = await fetchJSON<Array<{ name: string; version: string }>>(
      fetchImpl,
      `${server}meta.json`,
    )

    if (fileList) {
      for (const file of fileList) {
        const localVersion = get(version, file.name, FCD_DEFAULT_VERSION)
        if (file.version > localVersion) {
          // eslint-disable-next-line no-console
          console.log(
            `Updating ${file.name}: current ${localVersion}, remote ${file.version}, mode ${cacheMode}`,
          )
          const data = await fetchJSON<unknown>(fetchImpl, `${server}${file.name}.json`)
          if (data) {
            // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
            dispatch(createUpdateFCDAction(data as Parameters<typeof createUpdateFCDAction>[0]))
          } else {
            flag = false
          }
        } else {
          // eslint-disable-next-line no-console
          console.log(
            `No newer version of ${file.name}: current ${localVersion}, remote ${file.version}, mode ${cacheMode}`,
          )
        }
      }
    } else {
      flag = false
    }

    if (flag) {
      // eslint-disable-next-line no-console
      console.log(`Update fcd from ${server} successfully in mode ${cacheMode}.`)
      break
    } else {
      console.warn(`Update fcd from ${server} failed in mode ${cacheMode}.`)
    }
  }
}

const readWctfMeta = async (): Promise<{ version?: string } | undefined> => {
  try {
    // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
    return (await fs.readJSON(WCTF_DB_META_PATH)) as { version?: string }
  } catch (_) {
    return undefined
  }
}

const parseWctfData = async (): Promise<Record<string, unknown> | undefined> => {
  const data: Record<string, unknown> = {}
  try {
    const dbPaths = globSync(`${WCTF_DB_FILE_PATH}/*.nedb`, { windowsPathsNoEscape: true })
    await BluebirdPromise.map(dbPaths, async (dbPath) => {
      const name = basename(dbPath, '.nedb')
      if (!(name in WCTF_DB_KEY)) return
      const buf = await fs.readFile(dbPath)
      const entryLines = buf.toString().split('\n').filter(Boolean)
      data[name] = _(entryLines)
        .map((content) => JSON.parse(content) as unknown)
        .keyBy(WCTF_DB_KEY[name])
        .value()
    })
  } catch (e) {
    console.error(e instanceof Error ? e.stack : String(e))
    return undefined
  }
  return data
}

const loadWctfDb = async (dispatch: WctfDispatch): Promise<void> => {
  try {
    // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
    const meta = (await fs.readJSON(WCTF_DB_META_PATH)) as { version: string }
    const data = await parseWctfData()
    if (data) {
      dispatch(
        createWctfDbUpdateAction({
          version: meta.version,
          lastModified: +new Date(),
          ...data,
        }),
      )
    }
  } catch (e) {
    console.error(e instanceof Error ? e.stack : String(e))
  }
}

export async function ensureWctfDbDirs(): Promise<void> {
  await fs.ensureDir(WCTF_DB_ROOT)
  await fs.ensureDir(join(WCTF_DB_ROOT, 'node_modules'))
}

/**
 * Ensure the local wctf-db directory, then install the latest package when the
 * installed or in-state version is behind the registry.
 */
export async function updateWctfDb(
  dispatch: WctfDispatch,
  { fetchImpl = defaultFetch, version = '0.0.0', force = false }: WctfUpdateOptions = {},
): Promise<void> {
  let updateFlag = false
  const meta = await readWctfMeta()

  if (!meta) updateFlag = true
  if (get(meta, 'version') !== version) updateFlag = true

  const npmConfig = getNpmConfig(WCTF_DB_ROOT)
  const data = await fetchJSON<{ version?: string }>(
    fetchImpl,
    `${npmConfig.registry}${WCTF_PACKAGE_NAME}/latest`,
  )

  if (!data?.version) {
    console.warn("Can't find update info for wctf-db")
  }

  updateFlag = updateFlag || get(data, 'version', version) !== version

  if (updateFlag) {
    try {
      await installPackage(WCTF_PACKAGE_NAME, data?.version, npmConfig)
      await loadWctfDb(dispatch)
      // eslint-disable-next-line no-console
      console.log(`wctf-db updated to ${data?.version}`)
    } catch (e) {
      console.error(e)
    }
  } else {
    if (force) await loadWctfDb(dispatch)
    // eslint-disable-next-line no-console
    console.log(`No update for wctf-db, current: ${version}, remote: ${get(data, 'version')}`)
  }
}
