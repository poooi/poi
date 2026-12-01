import { ASSET_FILES } from 'virtual:poi-assets'

const normalizePath = (value: string): string =>
  value
    .replace(/\\/g, '/')
    .replace(/^[a-zA-Z]:\//, '')
    .replace(/^\.\//, '')
    .replace(/^\/+/, '')
    .replace(/\/+/g, '/')

const isAsset = (value: string): boolean => ASSET_FILES.has(normalizePath(value))

const readAssetDirectory = (directory: string): string[] => {
  const prefix = `${normalizePath(directory).replace(/\/$/, '')}/`
  const names = new Set<string>()

  for (const file of ASSET_FILES) {
    if (!file.startsWith(prefix)) continue
    const remainder = file.slice(prefix.length)
    if (!remainder) continue
    names.add(remainder.split('/')[0])
  }

  return Array.from(names).sort()
}

export const existsSync = (path: string): boolean => isAsset(path)
export const accessSync = (path: string): void => {
  if (!isAsset(path)) throw new Error(`ENOENT: ${path}`)
}
export const readdirSync = (path: string): string[] => readAssetDirectory(path)
export const readdir = async (path: string): Promise<string[]> => readAssetDirectory(path)
export const readJSONSync = (): Record<string, never> => ({})
export const readJsonSync = readJSONSync
export const readJSON = async (): Promise<Record<string, never>> => ({})
export const readJson = readJSON
export const readFileSync = (): string => ''
export const readFile = async (): Promise<string> => ''
export const writeFileSync = (): void => undefined
export const writeFile = async (): Promise<void> => undefined
export const writeJSON = async (): Promise<void> => undefined
export const writeJson = async (): Promise<void> => undefined
export const ensureDirSync = (): void => undefined
export const ensureDir = async (): Promise<void> => undefined
export const ensureFileSync = (): void => undefined
export const remove = async (): Promise<void> => undefined
export const unlink = async (): Promise<void> => undefined
export const move = async (): Promise<void> => undefined
export const pathExists = async (path: string): Promise<boolean> => isAsset(path)
export const lstatSync = (path: string) => ({
  isDirectory: () => !isAsset(path),
  isFile: () => isAsset(path),
})
export const lstat = async (path: string) => lstatSync(path)
export const realpathSync = (path: string): string => path
export const statSync = (path: string) => ({ ...lstatSync(path), size: 0 })
export const mkdtempSync = (prefix: string): string => prefix
export const mkdtemp = async (prefix: string): Promise<string> => prefix
export const createWriteStream = () => ({
  end: () => undefined,
  on: () => undefined,
  write: () => true,
})

export const constants = {
  F_OK: 0,
  R_OK: 4,
  W_OK: 2,
  X_OK: 1,
}

const fsExtra = {
  accessSync,
  constants,
  createWriteStream,
  ensureDir,
  ensureDirSync,
  ensureFileSync,
  existsSync,
  lstat,
  lstatSync,
  mkdtemp,
  mkdtempSync,
  move,
  pathExists,
  readFile,
  readFileSync,
  readJson,
  readJsonSync,
  readJSON,
  readJSONSync,
  readdir,
  readdirSync,
  realpathSync,
  remove,
  statSync,
  unlink,
  writeFile,
  writeFileSync,
  writeJson,
  writeJSON,
}

export default fsExtra
