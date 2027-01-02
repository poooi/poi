#!/usr/bin/env node

const fs = require('node:fs')
const path = require('node:path')

const packageMeta = require('../package.json')

const VERSION =
  /\bv?(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-[\da-z-]+(?:\.[\da-z-]+)*)?(?:\+[\da-z-]+(?:\.[\da-z-]+)*)?\b/i
const SYMBOL_CACHE_FOLDER = '.electron-symbols'
const DEFAULT_SENTRY_PROPERTIES = './sentry.properties'
const DEFAULT_SENTRY_URL = 'https://sentry.io'
const DEFAULT_SENTRY_ORG = 'poi'
const DEFAULT_SENTRY_PROJECT = 'poi'

// Matches the shipped architectures in electron-builder.config.js (x64 + arm64 across
// macOS, Windows, and Linux; win32/ia32 was dropped after Electron 36).
const SYMBOL_TARGETS = Object.freeze([
  { platform: 'darwin', arch: 'x64', artifactSuffix: 'dsym', difType: 'dsym' },
  { platform: 'darwin', arch: 'arm64', artifactSuffix: 'dsym', difType: 'dsym' },
  { platform: 'win32', arch: 'x64', artifactSuffix: 'symbols', difType: 'breakpad' },
  { platform: 'win32', arch: 'arm64', artifactSuffix: 'symbols', difType: 'breakpad' },
  { platform: 'linux', arch: 'x64', artifactSuffix: 'symbols', difType: 'breakpad' },
  { platform: 'linux', arch: 'arm64', artifactSuffix: 'symbols', difType: 'breakpad' },
])

// Recommended Sentry project settings for project 1250935 (poi/poi):
// - Replace legacy `ios` builtin symbol source with Electron and Microsoft symbol servers
// - Store 1 raw minidump crash report per issue so accepted/stored crash reports stay within quota
const RECOMMENDED_PROJECT_SETTINGS = Object.freeze({
  builtinSymbolSources: ['electron', 'microsoft'],
  storeCrashReports: 1,
})

function getElectronVersion(pkg = packageMeta) {
  if (!pkg) {
    return false
  }

  const electronVersion =
    (pkg.dependencies && pkg.dependencies.electron) ||
    (pkg.devDependencies && pkg.devDependencies.electron)

  if (!electronVersion) {
    return false
  }

  const matches = VERSION.exec(electronVersion)
  return matches ? matches[0].replace(/^v/i, '') : false
}

async function loadElectronGet() {
  try {
    return await import('@electron/get')
  } catch (err) {
    throw new Error(
      'Missing required package @electron/get. Run: npm install --save-dev @electron/get',
      { cause: err },
    )
  }
}

function loadSentryCli() {
  try {
    return require('@sentry/cli')
  } catch (err) {
    throw new Error(
      'Missing required package @sentry/cli. Run: npm install --no-save @sentry/cli',
      { cause: err },
    )
  }
}

function createSentryCli(
  SentryCliClass = loadSentryCli(),
  propertiesPath = DEFAULT_SENTRY_PROPERTIES,
) {
  if (propertiesPath && fs.existsSync(propertiesPath)) {
    return new SentryCliClass(propertiesPath)
  }
  return new SentryCliClass()
}

async function downloadSymbols(
  { version, platform, arch, artifactSuffix, cacheRoot = path.resolve(SYMBOL_CACHE_FOLDER) },
  electronGetLoader = loadElectronGet,
) {
  const { downloadArtifact } = await electronGetLoader()
  return downloadArtifact({
    version,
    artifactName: 'electron',
    platform,
    arch,
    artifactSuffix,
    cacheRoot,
  })
}

async function uploadSymbols({
  version = getElectronVersion(),
  targets = SYMBOL_TARGETS,
  cacheRoot = path.resolve(SYMBOL_CACHE_FOLDER),
  downloadFn = downloadSymbols,
  sentryCli = createSentryCli(),
} = {}) {
  if (!version) {
    throw new Error('Cannot detect electron version, check package.json')
  }

  console.info(`Downloading and uploading Electron v${version} debug symbols to Sentry...`)

  const uploaded = []
  for (const target of targets) {
    console.info(
      `Downloading ${target.platform}/${target.arch} (${target.artifactSuffix}) symbols for Electron v${version}...`,
    )
    const zipPath = await downloadFn({
      version,
      platform: target.platform,
      arch: target.arch,
      artifactSuffix: target.artifactSuffix,
      cacheRoot,
    })

    console.info(
      `Uploading ${target.platform}/${target.arch} (${target.difType}) symbols from ${zipPath}...`,
    )
    await sentryCli.execute(['debug-files', 'upload', '-t', target.difType, zipPath], true)
    uploaded.push({ ...target, zipPath })
  }

  console.info('Finished downloading and uploading Electron debug symbols to Sentry.')
  console.info(`Feel free to delete the ${SYMBOL_CACHE_FOLDER} cache directory.`)
  return uploaded
}

async function syncProjectSettings({
  authToken = process.env.SENTRY_AUTH_TOKEN,
  org = process.env.SENTRY_ORG || DEFAULT_SENTRY_ORG,
  project = process.env.SENTRY_PROJECT || DEFAULT_SENTRY_PROJECT,
  baseUrl = process.env.SENTRY_URL || DEFAULT_SENTRY_URL,
  storeCrashReports = RECOMMENDED_PROJECT_SETTINGS.storeCrashReports,
  builtinSymbolSources = [...RECOMMENDED_PROJECT_SETTINGS.builtinSymbolSources],
  fetchImpl = globalThis.fetch,
} = {}) {
  if (!authToken) {
    throw new Error('SENTRY_AUTH_TOKEN is required to sync Sentry project settings')
  }

  const normalizedBaseUrl = baseUrl.replace(/\/+$/, '')
  const url = `${normalizedBaseUrl}/api/0/projects/${encodeURIComponent(org)}/${encodeURIComponent(project)}/`
  const payload = {
    builtinSymbolSources,
    storeCrashReports,
  }

  const response = await fetchImpl(url, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${authToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  })

  if (!response.ok) {
    const details = await response.text()
    throw new Error(
      `Failed to update Sentry project settings (${response.status} ${response.statusText}): ${details}`,
    )
  }

  const updated = await response.json()
  console.info(
    `Updated Sentry project ${org}/${project}: builtinSymbolSources=${JSON.stringify(updated.builtinSymbolSources)}, storeCrashReports=${updated.storeCrashReports}`,
  )
  return updated
}

async function main(argv = process.argv.slice(2)) {
  if (argv.includes('--sync-project-settings')) {
    const storeCrashReportsEnv = process.env.SENTRY_STORE_CRASH_REPORTS
    const storeCrashReports =
      storeCrashReportsEnv !== undefined
        ? Number.parseInt(storeCrashReportsEnv, 10)
        : RECOMMENDED_PROJECT_SETTINGS.storeCrashReports
    await syncProjectSettings({ storeCrashReports })
    if (argv.includes('--only-project-settings')) {
      return
    }
  }

  await uploadSymbols()
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err)
    process.exitCode = 1
  })
}

module.exports = {
  DEFAULT_SENTRY_ORG,
  DEFAULT_SENTRY_PROJECT,
  DEFAULT_SENTRY_URL,
  RECOMMENDED_PROJECT_SETTINGS,
  SYMBOL_CACHE_FOLDER,
  SYMBOL_TARGETS,
  createSentryCli,
  downloadSymbols,
  getElectronVersion,
  main,
  syncProjectSettings,
  uploadSymbols,
}
