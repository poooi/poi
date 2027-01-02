export interface SymbolTarget {
  platform: 'darwin' | 'win32' | 'linux'
  arch: 'x64' | 'arm64'
  artifactSuffix: 'dsym' | 'symbols'
  difType: 'dsym' | 'breakpad'
}

export interface RecommendedProjectSettings {
  readonly builtinSymbolSources: readonly string[]
  readonly storeCrashReports: number
}

export interface SentryCliLike {
  execute(args: string[], live?: boolean): Promise<string>
}

export interface DownloadSymbolsOptions {
  version: string
  platform: string
  arch: string
  artifactSuffix: string
  cacheRoot?: string
}

export interface UploadSymbolsOptions {
  version?: string | false
  targets?: readonly SymbolTarget[]
  cacheRoot?: string
  downloadFn?: (options: DownloadSymbolsOptions) => Promise<string>
  sentryCli?: SentryCliLike
}

export interface SyncProjectSettingsOptions {
  authToken?: string
  org?: string
  project?: string
  baseUrl?: string
  storeCrashReports?: number
  builtinSymbolSources?: string[]
  fetchImpl?: typeof globalThis.fetch
}

export declare const DEFAULT_SENTRY_ORG: string
export declare const DEFAULT_SENTRY_PROJECT: string
export declare const DEFAULT_SENTRY_URL: string
export declare const RECOMMENDED_PROJECT_SETTINGS: RecommendedProjectSettings
export declare const SYMBOL_CACHE_FOLDER: string
export declare const SYMBOL_TARGETS: readonly SymbolTarget[]

export declare function getElectronVersion(
  pkg?: {
    dependencies?: Record<string, string>
    devDependencies?: Record<string, string>
  } | null,
): string | false

export declare function createSentryCli<T>(
  SentryCliClass?: new (...args: string[]) => T,
  propertiesPath?: string,
): T

export declare function downloadSymbols(
  options: DownloadSymbolsOptions,
  electronGetLoader?: () => Promise<{
    downloadArtifact: (details: Record<string, unknown>) => Promise<string>
  }>,
): Promise<string>

export declare function uploadSymbols(
  options?: UploadSymbolsOptions,
): Promise<Array<SymbolTarget & { zipPath: string }>>

export declare function syncProjectSettings(
  options?: SyncProjectSettingsOptions,
): Promise<Record<string, unknown>>

export declare function main(argv?: string[]): Promise<void>
