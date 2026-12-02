import { spawn } from 'node:child_process'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { createServer as createNetServer } from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const check = process.argv.includes('--check')
const profile = await mkdtemp(path.join(os.tmpdir(), 'poi-vite-hmr-'))
const electronProfile = path.join(profile, 'electron')
const appData = path.join(profile, 'poi-data')
await mkdir(appData, { recursive: true })
const vite = await createServer({ configFile: path.join(root, 'build/vite-poc-dev.config.mjs') })
let electronProcess
let browser

const getPort = async () =>
  new Promise((resolve, reject) => {
    const server = createNetServer()
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      server.close((error) => (error ? reject(error) : resolve(address.port)))
    })
  })

const waitFor = async (predicate, label, timeout = 45_000) => {
  const deadline = Date.now() + timeout
  let lastError
  while (Date.now() < deadline) {
    try {
      const result = await predicate()
      if (result) return result
    } catch (error) {
      lastError = error
    }
    await new Promise((resolve) => setTimeout(resolve, 200))
  }
  throw new Error(`Timed out waiting for ${label}${lastError ? `: ${lastError}` : ''}`)
}

try {
  await vite.listen()
  const viteUrl = vite.resolvedUrls.local[0].replace(/\/$/, '')
  if (viteUrl !== 'http://127.0.0.1:5175')
    throw new Error(`Unexpected Vite dev server URL: ${viteUrl}`)
  const debugPort = await getPort()
  const electronPath = (await import('electron')).default
  const env = { ...process.env, POI_APPDATA_PATH: appData, POI_VITE_DEV_SERVER: viteUrl }
  delete env.ELECTRON_RUN_AS_NODE

  electronProcess = spawn(
    electronPath,
    ['.', '--dev', `--user-data-dir=${electronProfile}`, `--remote-debugging-port=${debugPort}`],
    { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] },
  )
  electronProcess.stdout.pipe(process.stdout)
  electronProcess.stderr.pipe(process.stderr)
  electronProcess.once('exit', (code, signal) => {
    if (check && code && !process.exitCode) process.exitCode = 1
    if (!check && code !== null) process.exitCode = code
    if (signal && !check) process.exitCode = 1
  })

  const { chromium } = await import('playwright')
  browser = await waitFor(
    async () => chromium.connectOverCDP(`http://127.0.0.1:${debugPort}`),
    'Electron remote debugging endpoint',
  )
  const page = await waitFor(async () => {
    const pages = browser.contexts().flatMap((context) => context.pages())
    return pages.find(
      (candidate) =>
        candidate.url().startsWith('file:') && candidate.url().includes('/build/vite-poc-dev.html'),
    )
  }, 'file-origin poi main window')
  page.on('console', (message) => console.info(`[renderer:${message.type()}] ${message.text()}`))
  page.on('pageerror', (error) => console.error('[renderer:uncaught]', error.stack ?? error))
  const pageSession = await page.context().newCDPSession(page)
  await pageSession.send('Network.enable')
  await pageSession.send('Runtime.enable')
  const evaluate = async (expression) => {
    const { result, exceptionDetails } = await pageSession.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    })
    if (exceptionDetails) {
      throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text)
    }
    return result.value
  }
  await page.waitForSelector('#poi poi-main', { state: 'attached', timeout: 30_000 })
  await page.waitForSelector('webview', { timeout: 45_000 })

  const mainWindow = await evaluate(`({ protocol: location.protocol, isMain: window.isMain })`)
  if (mainWindow.protocol !== 'file:' || mainWindow.isMain !== true) {
    throw new Error('Vite HMR must run inside the real file-origin poi main window')
  }
  const localStyles = await waitFor(async () => {
    const styles =
      await evaluate(`['bootstrap-css', 'normalize-css', 'blueprint-css', 'blueprint-icon-css', 'fontawesome', 'custom-css']
          .map((id) => ({ id, loaded: Boolean(document.getElementById(id)?.sheet) }))`)
    return styles.every(({ loaded }) => loaded) ? styles : undefined
  }, 'original local stylesheet links')
  console.info(`[renderer setup] ${JSON.stringify({ mainWindow, localStyles })}`)

  if (!check) {
    console.info(`poi Vite HMR dev session running at ${viteUrl} in ${page.url()}`)
    await new Promise((resolve) => {
      const stop = () => resolve()
      process.once('SIGINT', stop)
      process.once('SIGTERM', stop)
      electronProcess.once('exit', stop)
    })
  } else {
    // Let the initial poi render and dev-server dependency transforms settle before measuring edits.
    await page.waitForTimeout(8_000)
    const { readFile, writeFile } = await import('node:fs/promises')
    const reactPath = path.join(root, 'views/components/main/parts/admiral-panel.tsx')
    const cssPath = path.join(root, 'assets/css/app.css')
    const reactNeedle = '      <SearchControl />'
    const reactSource = await readFile(reactPath, 'utf8')
    const cssSource = await readFile(cssPath, 'utf8')
    if (!reactSource.includes(reactNeedle)) throw new Error('React HMR edit anchor not found')

    const identity = await evaluate(`(() => {
      const webview = document.querySelector('webview')
      if (!webview) throw new Error('Live webview element not found')
      const store = window.__poiViteStore.store
      webview.__smokeWebviewToken = Math.random()
      store.__smokeStoreToken = Math.random()
      window.dispatch({ type: '@@LayoutUpdate', payload: { minishippane: { width: 917 } } })
      return {
        webviewToken: webview.__smokeWebviewToken,
        webviewContentsId: webview.getWebContentsId(),
        webviewConnected: webview.isConnected,
        storeToken: store.__smokeStoreToken,
        storeWidth: window.getStore('layout.minishippane.width'),
      }
    })()`)
    if (identity.storeWidth !== 917) throw new Error('Redux marker action did not update the store')

    let editedReact = reactSource
    let previousReactMarker
    let currentReactMarker
    let editedCss = cssSource
    let previousCssMarker
    let currentCssMarker
    try {
      const reactSamples = []
      const cssSamples = []
      for (let index = 0; index < 3; index += 1) {
        const label = `hmr-${Date.now()}-${index}`
        currentReactMarker = `      <SearchControl /><span id="poi-hmr-react-probe">${label}</span>`
        editedReact = previousReactMarker
          ? editedReact.replace(previousReactMarker, currentReactMarker)
          : editedReact.replace(reactNeedle, currentReactMarker)
        previousReactMarker = currentReactMarker
        await evaluate('window.__hmrProbeStart = performance.now()')
        await writeFile(reactPath, editedReact)
        reactSamples.push(
          await evaluate(`new Promise((resolve, reject) => {
          const checkForUpdate = () => {
            if (document.querySelector('#poi-hmr-react-probe')?.textContent === ${JSON.stringify(label)}) {
              resolve(performance.now() - window.__hmrProbeStart)
            } else if (performance.now() - window.__hmrProbeStart > 10_000) {
              reject(new Error('React marker did not render'))
            } else {
              requestAnimationFrame(checkForUpdate)
            }
          }
          requestAnimationFrame(checkForUpdate)
        })`),
        )

        currentCssMarker = `\n:root { --poi-vite-hmr-probe: ${index + 1}; }\n`
        editedCss = previousCssMarker
          ? editedCss.replace(previousCssMarker, currentCssMarker)
          : editedCss + currentCssMarker
        previousCssMarker = currentCssMarker
        await evaluate('window.__hmrProbeStart = performance.now()')
        await writeFile(cssPath, editedCss)
        cssSamples.push(
          await evaluate(`new Promise((resolve, reject) => {
          const started = performance.now()
          const checkForUpdate = () => {
            if (getComputedStyle(document.documentElement).getPropertyValue('--poi-vite-hmr-probe').trim() === '${index + 1}') {
              resolve(performance.now() - window.__hmrProbeStart)
            } else if (performance.now() - started > 10_000) {
              reject(new Error('CSS marker did not apply'))
            } else {
              requestAnimationFrame(checkForUpdate)
            }
          }
          requestAnimationFrame(checkForUpdate)
        })`),
        )
      }
      const after = await evaluate(`(() => ({
        webviewToken: document.querySelector('webview')?.__smokeWebviewToken,
        webviewContentsId: document.querySelector('webview')?.getWebContentsId(),
        webviewConnected: document.querySelector('webview')?.isConnected,
        storeToken: window.__poiViteStore.store.__smokeStoreToken,
        storeWidth: window.getStore('layout.minishippane.width'),
      }))()`)

      const median = (samples) => [...samples].sort((a, b) => a - b)[Math.floor(samples.length / 2)]
      const reactMs = median(reactSamples)
      const cssMs = median(cssSamples)
      const measurements = { reactSamples, reactMs, cssSamples, cssMs, identity, after }
      console.info(JSON.stringify(measurements, null, 2))
      if (identity.webviewToken !== after.webviewToken)
        throw new Error('Webview DOM identity changed')
      if (
        !after.webviewConnected ||
        !identity.webviewConnected ||
        identity.webviewContentsId !== after.webviewContentsId
      ) {
        throw new Error('Live webview was detached or replaced during HMR')
      }
      if (identity.storeToken !== after.storeToken)
        throw new Error('Redux store identity changed during HMR')
      if (identity.storeWidth !== after.storeWidth)
        throw new Error('Redux state changed during HMR')
      if ([...reactSamples, ...cssSamples].some((ms) => ms >= 200)) {
        throw new Error('Webview and Redux survived; at least one edit exceeded the <200 ms target')
      }
      console.info('Vite HMR verification passed')
    } finally {
      const currentReact = await readFile(reactPath, 'utf8')
      if (currentReactMarker && currentReact.includes(currentReactMarker)) {
        await writeFile(reactPath, currentReact.replace(currentReactMarker, reactNeedle))
      }
      const currentCss = await readFile(cssPath, 'utf8')
      if (currentCssMarker && currentCss.includes(currentCssMarker)) {
        await writeFile(cssPath, currentCss.replace(currentCssMarker, ''))
      }
    }
  }
} finally {
  await browser?.close().catch(() => {})
  if (electronProcess && electronProcess.exitCode === null) {
    electronProcess.kill('SIGTERM')
    await new Promise((resolve) => electronProcess.once('exit', resolve))
  }
  await vite.close()
  await rm(profile, { recursive: true, force: true })
}
