import type { ElectronApplication, Page } from 'playwright'

import { cp, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { _electron } from 'playwright'

import { version } from '../../package.json'

const fixtureName = 'poi-plugin-smoke-fixture'
const fixturePath = fileURLToPath(new URL(`./fixtures/${fixtureName}/`, import.meta.url))
const root = fileURLToPath(new URL('../../', import.meta.url))

function getTarget() {
  switch (process.env.POI_SMOKE_TARGET) {
    case 'dev':
      return { args: ['.'] }
    case 'compiled':
      return { args: ['app_compiled'] }
    case 'packaged': {
      const binary = process.env.POI_PACKAGED_BIN
      if (!binary) throw new Error('Set POI_PACKAGED_BIN to the unpacked poi executable.')
      return { executablePath: path.resolve(binary), args: [] }
    }
    default:
      throw new Error('Set POI_SMOKE_TARGET to dev, compiled, or packaged.')
  }
}

async function closeApp(app: ElectronApplication) {
  const child = app.process()
  const closed = await Promise.race([
    app.close().then(
      () => true,
      () => false,
    ),
    delay(10_000, false, { ref: false }),
  ])
  if (closed || child.exitCode !== null || child.signalCode !== null) return

  const exited = new Promise<void>((resolve) => child.once('exit', () => resolve()))
  child.kill('SIGKILL')
  await exited
}

export async function withElectron(
  check: (page: Page, app: ElectronApplication) => Promise<void>,
  options: { lastVersion?: string } = {},
) {
  const target = getTarget()
  const temp = await mkdtemp(path.join(os.tmpdir(), 'poi-smoke-'))
  const appData = path.join(temp, 'app-data')
  const userData = path.join(temp, 'user-data')
  const poiData = path.join(appData, 'poi')
  const stderr: string[] = []
  const errors: string[] = []
  const { promise: runtimeError, reject: rejectRuntimeError } = Promise.withResolvers<never>()
  // The window may report a startup error before firstWindow resolves.
  void runtimeError.catch(() => {})
  const reportError = (message: string) => {
    errors.push(message)
    rejectRuntimeError(new Error(message))
  }

  let app: ElectronApplication | undefined
  try {
    await mkdir(poiData, { recursive: true })
    await mkdir(userData)
    // Keep the poi pane usable on narrow displays and start past the welcome dialog.
    await writeFile(
      path.join(poiData, 'config.cson'),
      `poi:
  misc:
    shortcut: false
    analytics: false
    exceptionReporting: false
    homepage: "about:blank"
    language: "zh-CN"
  webview:
    useFixedResolution: false
  update:
    enable: false
    lastversion: "${options.lastVersion ?? version}"
`,
    )
    await cp(fixturePath, path.join(poiData, 'plugins', 'node_modules', fixtureName), {
      recursive: true,
    })

    // Match the empty Redux DB version so an offline startup never tries to install it.
    const dbPackage = path.join(poiData, 'wctf-db', 'node_modules', 'whocallsthefleet-database')
    await mkdir(dbPackage, { recursive: true })
    await writeFile(path.join(dbPackage, 'package.json'), '{"version":"0.0.0"}')

    // Chromium fetches use the resolver rule below. node-fetch uses Node's HTTPS agent.
    const env: Record<string, string> = {}
    for (const [name, value] of Object.entries(process.env)) {
      if (!/^(ELECTRON_RUN_AS_NODE|https?_proxy|no_proxy)$/i.test(name) && value !== undefined) {
        env[name] = value
      }
    }
    env.NODE_USE_ENV_PROXY = '1'
    env.HTTP_PROXY = 'http://127.0.0.1:9'
    env.HTTPS_PROXY = env.HTTP_PROXY
    app = await _electron.launch({
      ...target,
      cwd: root,
      env,
      args: [
        ...target.args,
        `--app-data-dir=${appData}`,
        `--user-data-dir=${userData}`,
        '--enable-logging=stderr',
        '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost',
      ],
      timeout: 30_000,
    })
    app
      .process()
      .stderr?.setEncoding('utf8')
      .on('data', (chunk: string) => stderr.push(chunk))
    app.on('console', (message) => {
      if (message.type() === 'error') reportError(`Main process: ${message.text()}`)
    })

    const context = app.context()
    context.setDefaultTimeout(10_000)
    // Context-level events cover the main window even before firstWindow resolves.
    context.on('weberror', (event) => {
      const error = event.error()
      reportError(`Renderer: ${error.stack ?? error.message}`)
    })
    context.on('console', (message) => {
      if (message.type() !== 'error') return
      const { url } = message.location()
      const text = message.text()
      // The settings pane attempts this metadata lookup even during an offline boot.
      if (
        text === 'Failed to load resource: net::ERR_NAME_NOT_RESOLVED' &&
        url.endsWith('/whocallsthefleet-database/latest')
      ) {
        return
      }
      reportError(`Renderer console: ${text}${url ? ` (${url})` : ''}`)
    })

    const page = await Promise.race([app.firstWindow({ timeout: 30_000 }), runtimeError])
    page.on('crash', () => reportError('The main renderer crashed.'))
    await Promise.race([check(page, app), runtimeError])

    const fatalStderr = stderr
      .join('')
      .split(/\r?\n/)
      .find((line) =>
        /\[init\] (uncaught error|unhandled rejection):|\bFATAL:|App threw an error during load|UnhandledPromiseRejectionWarning/.test(
          line,
        ),
      )
    if (fatalStderr) reportError(fatalStderr)
    if (errors.length > 0) throw new Error(errors[0])
  } catch (error) {
    const output = [...new Set(errors), stderr.join('').trim()].filter(Boolean).join('\n')
    if (!output) throw error
    throw new Error(`Electron smoke failed.\n${output}`, { cause: error })
  } finally {
    try {
      if (app) await closeApp(app)
    } finally {
      await rm(temp, { recursive: true, force: true, maxRetries: 5 })
    }
  }
}
