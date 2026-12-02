#!/usr/bin/env node
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { createServer } from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'

const { chromium } = createRequire(import.meta.url)('playwright-core')

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const args = process.argv.slice(2)
const getOption = (name, fallback) => {
  const index = args.indexOf(name)
  return index === -1 ? fallback : args[index + 1]
}
const flag = (name) => args.includes(name)
const candidate = getOption('--candidate', 'master')
const suppliedUrl = getOption('--renderer-url', process.env.POI_SMOKE_RENDERER_URL)
const rendererUrl = suppliedUrl ?? 'http://127.0.0.1:5175'
const appRoot = path.resolve(
  repoRoot,
  getOption(
    '--app-root',
    candidate === 'dev' ? '.' : candidate === 'vite' ? 'dist-vite' : 'app_compiled',
  ),
)
const devHtmlPath = pathToFileURL(path.join(appRoot, 'build/vite-poc-dev.html')).pathname
const timeoutMs = Number(getOption('--timeout-ms', '60000'))
const electronPath = (await import('electron')).default
const fixtureDependencyRoot =
  appRoot.endsWith('.asar') || existsSync(path.join(appRoot, 'node_modules', '@electron', 'remote'))
    ? appRoot
    : repoRoot
const fixtureRemotePath = path.join(fixtureDependencyRoot, 'node_modules', '@electron', 'remote')

assert.ok(['master', 'vite', 'dev'].includes(candidate), '--candidate must be master, vite, or dev')
if (candidate === 'dev') {
  assert.equal(
    rendererUrl.replace(/\/$/, ''),
    'http://127.0.0.1:5175',
    '--renderer-url must be the Vite dev server at http://127.0.0.1:5175',
  )
}

let devServer
if (candidate === 'dev' && !suppliedUrl) {
  const vite = await import('vite')
  devServer = await vite.createServer({
    configFile: path.join(repoRoot, 'build/vite-poc-dev.config.mjs'),
  })
  await devServer.listen()
}

const checks = []
const failures = []
let rendererSession
const evaluateRenderer = async (fn, value = undefined) => {
  const argument = value === undefined ? '' : `, ${JSON.stringify(value)}`
  const response = await rendererSession.send('Runtime.evaluate', {
    expression: `(${fn.toString()})(${argument.slice(2)})`,
    awaitPromise: true,
    returnByValue: true,
  })
  if (response.exceptionDetails) {
    throw new Error(
      response.exceptionDetails.exception?.description ?? response.exceptionDetails.text,
    )
  }
  return response.result.value
}
const waitForRenderer = async (fn, timeout = timeoutMs) => {
  const deadline = Date.now() + timeout
  while (Date.now() < deadline) {
    if (await evaluateRenderer(fn)) return true
    await delay(100)
  }
  return false
}
const check = async (name, fn) => {
  const started = performance.now()
  try {
    await fn()
    checks.push({ name, ms: Math.round(performance.now() - started), result: 'pass' })
    console.info(`PASS ${name}`)
  } catch (error) {
    checks.push({ name, ms: Math.round(performance.now() - started), result: 'fail' })
    failures.push({ name, error: error instanceof Error ? error.message : String(error) })
    console.error(`FAIL ${name}: ${failures.at(-1).error}`)
  }
}

async function freePort() {
  const server = createServer()
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  const { port } = server.address()
  await new Promise((resolve) => server.close(resolve))
  return port
}

async function waitForDevtools(port, child) {
  const endpoint = `http://127.0.0.1:${port}/json/version`
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`Electron exited early (${child.exitCode})`)
    if (output.includes('App threw an error during load')) {
      throw new Error(`Electron main entry failed during load:\n${output.slice(-12000)}`)
    }
    try {
      const response = await fetch(endpoint)
      if (response.ok) return
    } catch {
      // The local DevTools endpoint is not ready yet.
    }
    await delay(200)
  }
  throw new Error(`Electron DevTools endpoint did not start: ${endpoint}`)
}

const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'poi-electron-smoke-'))
const profile = path.join(tempRoot, 'profile')
const home = path.join(profile, 'home')
const appData = path.join(profile, 'app-data')
const poiData = path.join(appData, 'poi')
const pluginRoot = path.join(poiData, 'plugins', 'node_modules')
const goodPlugin = path.join(pluginRoot, 'poi-plugin-smoke-fixture')
const brokenPlugin = path.join(pluginRoot, 'poi-plugin-smoke-broken')
const detachedHtml = path.join(goodPlugin, 'detached.html')
await mkdir(goodPlugin, { recursive: true })
await mkdir(brokenPlugin, { recursive: true })
await writeFile(
  path.join(goodPlugin, 'package.json'),
  JSON.stringify(
    {
      name: 'poi-plugin-smoke-fixture',
      version: '1.0.0',
      main: candidate === 'master' ? 'index.cjs' : 'index.mjs',
      poiPlugin: { name: 'Smoke Fixture', windowURL: pathToFileURL(detachedHtml).href },
    },
    null,
    2,
  ),
)
await writeFile(
  path.join(goodPlugin, 'index.cjs'),
  `
const React = require('react')
const hostStore = require('views/create-store')
const hostEnv = require('views/env')
exports.reducer = (state = { count: 0 }, action) =>
  action.type === 'SMOKE_PLUGIN_INCREMENT' ? { count: state.count + 1 } : state
exports.pluginDidLoad = function () {
  window.__smokePluginHost = { React, hostStore, hostEnv }
}
`,
)
if (candidate !== 'master') {
  // A plugin-local React must never win over the host's copy, even on its first import.
  const localReact = path.join(goodPlugin, 'node_modules', 'react')
  await mkdir(localReact, { recursive: true })
  await writeFile(path.join(localReact, 'index.js'), "throw Error('loaded plugin-local React')")
  await writeFile(
    path.join(goodPlugin, 'index.mjs'),
    `import React from 'react'
import jsxRuntime from 'react/jsx-runtime'
import fixture from './index.cjs'
export const reducer = fixture.reducer
export function pluginDidLoad() {
  fixture.pluginDidLoad()
  window.__smokePluginHost.sharedESM =
    React === window.__smokePluginHost.React && jsxRuntime === window.require('react/jsx-runtime')
}
`,
  )
}
await writeFile(
  path.join(goodPlugin, 'detached.html'),
  `<!doctype html><meta charset="utf-8"><div id="result">starting</div><script>
  const remote = require(${JSON.stringify(fixtureRemotePath)})
  const root = remote.getGlobal('ROOT')
  const currentWindow = remote.getCurrentWindow()
  window.__smokeDetached = {
    api: typeof remote.getCurrentWindow === 'function' && currentWindow.webContents.getURL().includes('detached.html'),
    env: typeof root === 'string',
    path: location.href,
  }
  document.querySelector('#result').textContent = window.__smokeDetached.api && window.__smokeDetached.env ? 'ready' : 'failed'
</script>`,
)
await writeFile(
  path.join(brokenPlugin, 'index.cjs'),
  "throw new Error('intentional smoke plugin failure')\n",
)
await writeFile(
  path.join(brokenPlugin, 'package.json'),
  JSON.stringify(
    {
      name: 'poi-plugin-smoke-broken',
      version: '1.0.0',
      main: 'index.cjs',
      poiPlugin: { name: 'Smoke Broken' },
    },
    null,
    2,
  ),
)
await mkdir(poiData, { recursive: true })
await writeFile(
  path.join(poiData, 'config.cson'),
  JSON.stringify(
    {
      packageManager: { enablePluginCheck: false, enableAutoUpdate: false },
    },
    null,
    2,
  ),
)

const env = { ...process.env }
delete env.ELECTRON_RUN_AS_NODE
env.HOME = home
env.USERPROFILE = home
env.APPDATA = path.join(home, 'AppData', 'Roaming')
env.LOCALAPPDATA = path.join(home, 'AppData', 'Local')
env.XDG_CONFIG_HOME = path.join(home, '.config')
env.XDG_CACHE_HOME = path.join(home, '.cache')
env.XDG_DATA_HOME = path.join(home, '.local', 'share')
env.POI_APPDATA_PATH = poiData
await mkdir(home, { recursive: true })

const port = await freePort()
let launchRoot = appRoot
let launchCwd = appRoot.endsWith('.asar') ? path.dirname(appRoot) : appRoot
if (candidate === 'master') {
  // Older master builds do not honor POI_APPDATA_PATH on macOS; set the paths
  // before loading their real entry so they never touch the user's profile.
  launchRoot = path.join(tempRoot, 'master-launcher')
  launchCwd = appRoot.endsWith('.asar') ? repoRoot : appRoot
  await mkdir(launchRoot, { recursive: true })
  await writeFile(
    path.join(launchRoot, 'package.json'),
    JSON.stringify({ name: 'poi-smoke-launcher', version: '1.0.0', main: 'main.cjs' }),
  )
  await writeFile(
    path.join(launchRoot, 'main.cjs'),
    `
      const path = require('node:path')
      const { app } = require('electron')
      const { createRequire } = require('node:module')
      const mainEntry = process.mainModule
      const fallbackRequire = mainEntry.require.bind(mainEntry)
      const appRequire = createRequire(path.join(${JSON.stringify(appRoot)}, 'index.js'))
      app.setName('poi')
      app.setPath('appData', ${JSON.stringify(path.join(profile, 'app-data'))})
      app.setPath('userData', ${JSON.stringify(path.join(profile, 'user-data'))})
      app.setPath('cache', ${JSON.stringify(path.join(profile, 'cache'))})
      app.setAppPath(${JSON.stringify(appRoot)})
      mainEntry.require = id =>
        id.startsWith('./lib/') && !id.slice('./lib/'.length).includes('/')
          ? appRequire(id)
          : fallbackRequire(id)
      process.chdir(${JSON.stringify(launchCwd)})
      require(path.join(${JSON.stringify(appRoot)}, 'index.js'))
    `,
  )
}
if (candidate === 'dev') {
  env.POI_VITE_DEV_SERVER = rendererUrl
}
const electronArgs = [
  launchRoot,
  `--user-data-dir=${path.join(profile, 'user-data')}`,
  `--remote-debugging-port=${port}`,
  '--disable-background-networking',
  '--host-resolver-rules=MAP * ~NOTFOUND,EXCLUDE 127.0.0.1',
  ...(candidate === 'dev' ? ['--dev'] : []),
]
const child = spawn(electronPath, electronArgs, {
  cwd: launchCwd,
  env,
  stdio: ['ignore', 'pipe', 'pipe'],
})
let output = ''
for (const stream of [child.stdout, child.stderr]) {
  stream.setEncoding('utf8')
  stream.on('data', (chunk) => {
    output += chunk
  })
}

let browser
let appPage
const pageErrors = []
try {
  await waitForDevtools(port, child)
  browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`)
  const context = browser.contexts()[0]
  context.on('page', (page) =>
    page.on('pageerror', (error) =>
      pageErrors.push({ url: page.url(), error: error.stack ?? error.message }),
    ),
  )
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    appPage = context.pages().find((page) =>
      candidate === 'dev'
        ? (() => {
            const url = new URL(page.url())
            return url.protocol === 'file:' && url.pathname.endsWith('/build/vite-poc-dev.html')
          })()
        : page.url().includes('index.html') || page.url().includes('vite-poc-dev.html'),
    )
    if (appPage) break
    await delay(100)
  }
  assert.ok(
    appPage,
    `main Electron renderer did not open the candidate page (observed: ${browser
      .contexts()
      .flatMap((item) => item.pages())
      .map((page) => page.url())
      .join(', ')})`,
  )
  if (candidate === 'dev') {
    assert.ok(
      appPage.url().includes('vite-poc-dev.html'),
      `dev candidate opened ${appPage.url()} instead of the Vite dev renderer`,
    )
  }
  rendererSession = await context.newCDPSession(appPage)
  appPage.on('pageerror', (error) =>
    pageErrors.push({ url: appPage.url(), error: error.stack ?? error.message }),
  )

  await appPage.waitForSelector('#poi', { state: 'attached', timeout: timeoutMs })
  await appPage.waitForSelector('poi-main .main-panel-content', {
    state: 'attached',
    timeout: timeoutMs,
  })
  await appPage.waitForSelector('poi-main .teitoku-panel', {
    state: 'attached',
    timeout: timeoutMs,
  })
  await appPage.waitForSelector('poi-main .resource-panel', {
    state: 'attached',
    timeout: timeoutMs,
  })
  const pluginManagerReady = await waitForRenderer(() => Boolean(window.__smokePluginHost), 8000)

  await check('Electron entry and renderer panels', async () => {
    assert.equal(await appPage.title(), 'poi')
    assert.equal(await evaluateRenderer(() => window.isMain), true)
    if (candidate === 'dev') {
      const pageUrl = new URL(appPage.url())
      assert.equal(
        pageUrl.protocol,
        'file:',
        'dev main window should stay on the local file:// renderer page',
      )
      assert.equal(pageUrl.pathname, devHtmlPath)
      assert.notEqual(pageUrl.origin, new URL(rendererUrl).origin)
    }
    assert.equal(await appPage.locator('#poi').count(), 1)
    assert.equal(await appPage.locator('poi-main .teitoku-panel').count(), 1)
    assert.equal(await appPage.locator('poi-main .resource-panel').count(), 1)
    assert.equal(await appPage.locator('poi-main .repair-panel').count(), 1)
  })

  await check('Plugin manager fixture discovery and load', async () => {
    const result = await evaluateRenderer(() => {
      const plugins = window.getStore('plugins')
      const loaded = plugins.find((item) => item.packageName === 'poi-plugin-smoke-fixture')
      const broken = plugins.find((item) => item.packageName === 'poi-plugin-smoke-broken')
      return {
        loaded: loaded?.isRead && loaded?.enabled,
        broken: broken?.isBroken,
        error: loaded?.loadError,
        discovered: plugins.map((item) => item.packageName),
      }
    })
    assert.equal(pluginManagerReady, true, JSON.stringify(result))
    assert.equal(result.loaded, true)
    assert.equal(result.broken, true)
  })

  await check('Redux store dispatch and plugin reducer', async () => {
    const result = await evaluateRenderer(
      async ({ poiData, candidate }) => {
        const plugin = window.__smokePluginHost
        const actualHost =
          candidate === 'dev'
            ? window.__poiViteStore
            : window.require(
                require('path').join(
                  window.require('@electron/remote').getGlobal('ROOT'),
                  'views/create-store',
                ),
              )
        const React = window.require('react')
        const before = actualHost.getStore('ext.poi-plugin-smoke-fixture._.count')
        actualHost.store.dispatch({ type: 'SMOKE_PLUGIN_INCREMENT' })
        const managerPlugin = window
          .getStore('plugins')
          .find((item) => item.packageName === 'poi-plugin-smoke-fixture')
        return {
          singletonReact: plugin?.React === React,
          sharedESM: plugin?.sharedESM,
          hostStore: plugin?.hostStore?.store === actualHost.store,
          windowStoreDispatch: window.dispatch === actualHost.store.dispatch,
          hostEnv: typeof plugin?.hostEnv?.ROOT === 'string',
          isolatedAppData: plugin?.hostEnv?.APPDATA_PATH === poiData,
          before,
          count: actualHost.getStore('ext.poi-plugin-smoke-fixture._.count'),
          registeredReducer: typeof managerPlugin?.reducer,
          managerLoaded: managerPlugin?.isRead && managerPlugin?.enabled,
        }
      },
      { poiData, candidate },
    )
    assert.equal(result.singletonReact, true, JSON.stringify(result))
    if (candidate !== 'master') assert.equal(result.sharedESM, true, JSON.stringify(result))
    assert.equal(result.hostStore, true, JSON.stringify(result))
    assert.equal(result.windowStoreDispatch, true)
    assert.equal(result.hostEnv, true)
    assert.equal(result.isolatedAppData, true)
    assert.equal(result.managerLoaded, true, JSON.stringify(result))
    assert.equal(result.before, 0)
    assert.equal(result.count, 1)
    assert.equal(result.registeredReducer, 'function')
  })

  await check('Theme stylesheet loading and runtime swap', async () => {
    const result = await evaluateRenderer(
      async ({ candidate }) => {
        const { config } = window
        const linkState = (id) => {
          const link = document.getElementById(id)
          if (!(link instanceof HTMLLinkElement)) return null
          return {
            href: link.href,
            local: link.href.startsWith('file:'),
            loaded: Boolean(link.sheet),
          }
        }
        config.set('poi.appearance.vibrant', 1)
        await new Promise((resolve) => setTimeout(resolve, 500))
        return {
          bootstrap: linkState('bootstrap-css'),
          normalize: linkState('normalize-css'),
          blueprint: linkState('blueprint-css'),
          blueprintIcons: linkState('blueprint-icon-css'),
          fontawesome: linkState('fontawesome'),
          custom: linkState('custom-css'),
          app:
            candidate === 'dev'
              ? Array.from(document.querySelectorAll('style[data-vite-dev-id]')).some((style) =>
                  style.dataset.viteDevId?.includes('/assets/css/app.css'),
                )
              : Array.from(document.styleSheets).some((sheet) =>
                  /(?:\/assets\/css\/app\.css|\/poi\.css)(?:[?#]|$)/.test(sheet.href ?? ''),
                ),
          appEffect: getComputedStyle(document.querySelector('.poi')).display,
          backgroundToken: getComputedStyle(document.body)
            .getPropertyValue('--poi-background-color')
            .trim(),
          vibrant: linkState('blueprint-vibrant-css'),
          theme:
            document.body.classList.contains('bp6-dark') ||
            document.body.classList.contains('bp6-focus-disabled'),
        }
      },
      { candidate },
    )
    if (candidate !== 'dev') {
      for (const id of [
        'bootstrap',
        'normalize',
        'blueprint',
        'blueprintIcons',
        'fontawesome',
        'custom',
      ]) {
        assert.equal(result[id]?.local, true, `${id} stylesheet should use a local file URL`)
        assert.equal(result[id]?.loaded, true, `${id} stylesheet should be loaded`)
      }
    }
    assert.equal(result.app, true)
    assert.equal(result.appEffect, 'flex')
    assert.match(result.backgroundToken, /rgb\(/)
    assert.equal(result.vibrant?.local, true)
    assert.equal(result.vibrant?.loaded, true)
    assert.equal(result.theme, true)
  })

  await check('Live Electron webview and isolated preload bridge', async () => {
    const result = await evaluateRenderer(async () => {
      const view = document.querySelector('webview.kancolle-webview')
      if (!view) throw new Error('game webview element is missing')
      const token = view
      const html =
        '<!doctype html><meta charset="utf-8"><title>poi smoke guest</title><script>window.__smokeGuest = "ready"</script>'
      const attachDeadline = Date.now() + 15000
      while (Date.now() < attachDeadline && !view.getWebContentsId?.()) {
        await new Promise((resolve) => setTimeout(resolve, 100))
      }
      if (!view.getWebContentsId?.()) throw new Error('webview guest did not attach')
      await view.loadURL(`data:text/html,${encodeURIComponent(html)}`)
      const deadline = Date.now() + 15000
      let guest
      while (Date.now() < deadline) {
        try {
          guest = await view.executeJavaScript(
            '({ title: document.title, marker: window.__smokeGuest, bridge: typeof window.poiPreloadBridge === "object" })',
          )
          if (guest.marker === 'ready') break
        } catch {
          // The guest frame can be unavailable while it is navigating.
        }
        await new Promise((resolve) => setTimeout(resolve, 100))
      }
      return { sameElement: document.querySelector('webview.kancolle-webview') === token, guest }
    })
    assert.equal(result.sameElement, true)
    assert.equal(result.guest.title, 'poi smoke guest')
    assert.equal(result.guest.marker, 'ready')
    assert.equal(result.guest.bridge, true)
  })

  await check('Detached plugin window and preload host APIs', async () => {
    const exists = await waitForRenderer(() => {
      const { BrowserWindow } = require('electron').remote
      const plugin = window
        .getStore('plugins')
        .find((item) => item.packageName === 'poi-plugin-smoke-fixture')
      const pluginWindow = plugin?.pluginWindow
      const ownedId = pluginWindow?.webContents?.id
      return (
        Number.isInteger(ownedId) &&
        BrowserWindow.getAllWindows().some(
          (current) =>
            current.webContents.id === ownedId &&
            current.webContents.getURL().includes('detached.html'),
        )
      )
    }, 20000)
    assert.equal(exists, true, 'plugin lifecycle should open a window owned by the fixture plugin')
    const result = await evaluateRenderer(async () => {
      const { BrowserWindow } = require('electron').remote
      const plugin = window
        .getStore('plugins')
        .find((item) => item.packageName === 'poi-plugin-smoke-fixture')
      const win = BrowserWindow.getAllWindows().find((item) =>
        item.webContents.getURL().includes('detached.html'),
      )
      return {
        pluginOwnsWindow: plugin?.pluginWindow === win,
        detached: await win?.webContents.executeJavaScript('window.__smokeDetached || null'),
      }
    })
    assert.equal(result.pluginOwnsWindow, true)
    assert.equal(result.detached.api, true)
    assert.equal(result.detached.env, true)
  })

  await check('Plugin load errors stay contained', async () => {
    const result = await evaluateRenderer(() => {
      const plugin = window
        .getStore('plugins')
        .find((item) => item.packageName === 'poi-plugin-smoke-broken')
      return { broken: plugin?.isBroken, enabled: plugin?.enabled, error: plugin?.loadError }
    })
    assert.equal(result.broken, true)
    assert.equal(result.enabled, false)
    assert.match(result.error, /intentional smoke plugin failure/)
    assert.equal(await appPage.locator('#poi').count(), 1, 'main renderer should remain mounted')
  })

  await check('No uncaught renderer or bootstrap errors', async () => {
    await delay(250)
    assert.equal(child.exitCode, null, 'Electron should remain running')
    assert.deepEqual(pageErrors, [])
    assert.doesNotMatch(output, /\[init\] uncaught error:|\[init\] unhandled rejection:/)
  })
  const observedPageUrl = appPage.url()
  console.info(
    JSON.stringify(
      {
        candidate,
        appRoot,
        pageUrl: observedPageUrl,
        pageOrigin: new URL(observedPageUrl).origin,
        checks,
        failures,
      },
      null,
      2,
    ),
  )
  if (failures.length) process.exitCode = 1
} catch (error) {
  console.error(error)
  if (rendererSession) {
    rendererSession.on('Runtime.consoleAPICalled', ({ type, args }) => {
      if (type === 'error') console.error(...args.map((arg) => arg.value ?? arg.description))
    })
    await rendererSession.send('Runtime.enable').catch(() => {})
    const snapshot = await rendererSession
      .send('Runtime.evaluate', {
        expression:
          'JSON.stringify({url:location.href,title:document.title,ready:document.readyState,body:document.body?.innerHTML.slice(0,6000),main:typeof window.isMain,root:typeof window.ROOT,require:typeof require})',
        returnByValue: true,
      })
      .catch(() => undefined)
    if (snapshot?.result?.value)
      console.error('--- Renderer snapshot ---\n' + snapshot.result.value)
  }
  if (output) console.error('--- Electron output ---\n' + output.slice(-12000))
  process.exitCode = 1
} finally {
  if (devServer) await devServer.close()
  if (rendererSession) await rendererSession.detach().catch(() => {})
  if (browser) await browser.close().catch(() => {})
  if (child.exitCode === null) {
    child.kill('SIGTERM')
    await Promise.race([new Promise((resolve) => child.once('exit', resolve)), delay(5000)])
    if (child.exitCode === null) child.kill('SIGKILL')
  }
  if (!flag('--keep-profile')) {
    await rm(tempRoot, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
  }
}
