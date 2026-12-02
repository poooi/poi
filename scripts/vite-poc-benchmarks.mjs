#!/usr/bin/env node
import { path7za } from '7zip-bin'
import { spawn } from 'node:child_process'
import { chmod, copyFile, mkdir, rm, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

const args = Object.fromEntries(
  process.argv.slice(2).map((arg) => {
    const [key, ...value] = arg.replace(/^--/, '').split('=')
    return [key, value.join('=')]
  }),
)

const runs = Number(args.runs ?? 5)
const app = args.app && path.resolve(args.app)
const executable =
  (args.electron ?? args.executable) && path.resolve(args.electron ?? args.executable)
const appAsar = args['app-asar'] && path.resolve(args['app-asar'])
const launcher = args.launcher && path.resolve(args.launcher)
const expectedAppPath = args['expected-app-path'] && path.resolve(args['expected-app-path'])
const launchCwd = args.cwd && path.resolve(args.cwd)
const verbose = args.verbose === 'true'
const asar = args.asar && path.resolve(args.asar)
const output = path.resolve(args.output ?? process.cwd())

if (!Number.isInteger(runs) || runs < 1 || runs % 2 === 0) {
  throw new Error('--runs must be an odd positive integer (the plan uses 5)')
}

await mkdir(output, { recursive: true })

if (asar) {
  const { size } = await stat(asar)
  console.info(`app.asar bytes: ${size}`)
}

if (app) {
  const archive = path.join(output, `${path.basename(app)}.7z`)
  const sevenZip = path.join(output, '7za')
  await rm(archive, { force: true })
  await copyFile(path7za, sevenZip)
  await chmod(sevenZip, 0o755)
  await new Promise((resolve, reject) => {
    const child = spawn(sevenZip, ['a', '-t7z', archive, app], { stdio: 'inherit' })
    child.once('error', reject)
    child.once('exit', (code) => (code === 0 ? resolve() : reject(new Error(`7za exited ${code}`))))
  })
  const { size } = await stat(archive)
  console.info(`compressed app 7z bytes: ${size} (${archive})`)
}

if (executable) {
  const results = []
  const samples = path.join(output, 'launch-samples.json')
  for (let run = 0; run < runs; run += 1) {
    const port = 9400 + run
    const profile = path.join(output, `profile-${run + 1}`)
    const env = { ...process.env }
    delete env.ELECTRON_RUN_AS_NODE
    env.POI_APPDATA_PATH = profile
    if (launcher && appAsar) {
      env.POI_APP_ASAR = appAsar
      env.POI_BENCH_PROFILE = profile
    }
    const start = performance.now()
    const launchArgs = [
      ...(launcher ? [launcher] : appAsar ? [appAsar] : []),
      `--user-data-dir=${profile}`,
      `--remote-debugging-port=${port}`,
      '--no-first-run',
    ]
    const child = spawn(executable, launchArgs, {
      cwd: launchCwd ?? process.cwd(),
      env,
      stdio: verbose ? 'inherit' : 'ignore',
    })
    child.once('error', (error) => {
      child.spawnError = error
    })
    try {
      const mounted = await waitForPoi(
        port,
        child,
        start,
        args.screenshot && path.resolve(args.screenshot),
        expectedAppPath,
      )
      results.push({ run: run + 1, elapsedMs: mounted.elapsedMs, appPath: mounted.appPath })
      console.info(
        `launch ${run + 1}: ${mounted.elapsedMs.toFixed(1)} ms; app.getAppPath(): ${mounted.appPath}`,
      )
    } catch (error) {
      results.push({ run: run + 1, error: error instanceof Error ? error.message : String(error) })
      console.error(`launch ${run + 1}: failed (${results.at(-1).error})`)
    } finally {
      if (!child.spawnError) {
        child.kill('SIGTERM')
        await Promise.race([new Promise((resolve) => child.once('exit', resolve)), delay(3000)])
      }
    }
  }
  const timings = results.flatMap(({ elapsedMs }) => (elapsedMs === undefined ? [] : [elapsedMs]))
  timings.sort((a, b) => a - b)
  const medianMs = timings.length === runs ? timings[(runs - 1) / 2] : null
  await writeFile(samples, `${JSON.stringify({ results, medianMs }, null, 2)}\n`)
  if (medianMs === null) {
    console.error(`cold start median unavailable: ${timings.length}/${runs} launches mounted`)
    process.exitCode = 1
  } else {
    console.info(`cold start median: ${medianMs.toFixed(1)} ms (${runs} runs)`)
  }
}

async function waitForPoi(port, child, start, screenshot, expectedAppPath) {
  const endpoint = `http://127.0.0.1:${port}/json/list`
  const timeout = start + Number(args['timeout-ms'] ?? 60_000)
  let lastTarget = 'none'
  let lastPage = 'unavailable'
  let lastAppPath = 'not checked'
  while (performance.now() < timeout) {
    if (child.spawnError) {
      throw new Error(`Electron failed to spawn: ${child.spawnError.message}`)
    }
    if (child.exitCode !== null || child.signalCode !== null) {
      throw new Error(
        `Electron exited before mount (${child.signalCode ?? `code ${child.exitCode}`})`,
      )
    }
    try {
      const targets = await (await fetch(endpoint)).json()
      const target = targets.find(
        (item) => item.url.includes('index.html') && item.webSocketDebuggerUrl,
      )
      if (target) {
        lastTarget = target.url
        const ws = new WebSocket(target.webSocketDebuggerUrl)
        await new Promise((resolve, reject) => {
          ws.addEventListener('open', resolve, { once: true })
          ws.addEventListener('error', reject, { once: true })
        })
        let id = 0
        const pending = new Map()
        ws.addEventListener('message', ({ data }) => {
          const response = JSON.parse(data)
          if (
            verbose &&
            ['Runtime.exceptionThrown', 'Runtime.consoleAPICalled', 'Log.entryAdded'].includes(
              response.method,
            )
          ) {
            console.error(
              `CDP ${response.method}: ${JSON.stringify(response.params).slice(0, 2000)}`,
            )
          }
          if (pending.has(response.id)) {
            pending.get(response.id)(response)
            pending.delete(response.id)
          }
        })
        const send = (method, params = {}) => {
          const requestId = ++id
          ws.send(JSON.stringify({ id: requestId, method, params }))
          return new Promise((resolve) => pending.set(requestId, resolve))
        }
        await send('Runtime.enable')
        if (verbose) await send('Log.enable')
        while (performance.now() < timeout) {
          const response = await send('Runtime.evaluate', {
            expression: `(() => {
              const root = document.querySelector('#poi');
              const panels = ['.teitoku-panel','.resource-panel','.repair-panel','.construction-panel','.expedition-panel','.task-panel'];
              return {
                mounted: !!root?.children.length && panels.every((s) => {
                  const e = document.querySelector(s);
                  return e && e.getBoundingClientRect().width > 0 && e.getBoundingClientRect().height > 0;
                }),
                href: location.href,
                title: document.title,
                readyState: document.readyState,
                root: root?.innerText?.slice(0, 300) ?? null,
              };
            })()`,
            returnByValue: true,
          })
          const state = response.result?.result?.value
          if (state) lastPage = JSON.stringify(state)
          if (lastAppPath === 'not checked' && state) {
            const appPathResponse = await send('Runtime.evaluate', {
              expression: "require('@electron/remote').app.getAppPath()",
              returnByValue: true,
            })
            lastAppPath =
              appPathResponse.result?.result?.value ?? JSON.stringify(appPathResponse.result)
            if (expectedAppPath && lastAppPath !== expectedAppPath) {
              throw new Error(
                `app.getAppPath() mismatch: expected ${expectedAppPath}; got ${lastAppPath}`,
              )
            }
          }
          if (state?.mounted === true) {
            const appPath = lastAppPath
            if (screenshot) {
              const visual = await send('Runtime.evaluate', {
                expression: `(async () => {
                  const link = document.createElement('link');
                  link.rel = 'stylesheet';
                  link.href = './assets/css/blueprint-vibrant.css';
                  const loaded = new Promise((resolve) => { link.onload = resolve; link.onerror = resolve; });
                  document.head.append(link);
                  await loaded;
                  const visualMode = ${JSON.stringify(args.visual ?? 'positive')};
                  if (visualMode === 'negative') {
                    const override = document.createElement('style');
                    override.textContent = '.bp6-dialog { backdrop-filter: none !important; }';
                    document.head.append(override);
                  }
                  const stage = document.createElement('div');
                  stage.style.cssText = 'position:fixed;inset:15%;z-index:2147483647;background:linear-gradient(115deg,#082f49,#0f766e 35%,#d97706 65%,#7e22ce);display:grid;place-items:center';
                  stage.innerHTML = '<div class="bp6-dialog" style="width:55vw;height:45vh;display:grid;place-items:center;font:24px sans-serif;color:var(--bp-text-color);">Vibrant SVG #blur comparison</div>';
                  document.body.append(stage);
                  await new Promise(requestAnimationFrame);
                  const dialog = stage.firstElementChild;
                  return { filter: getComputedStyle(dialog).backdropFilter, url: link.href, visualMode };
                })()`,
                awaitPromise: true,
                returnByValue: true,
              })
              const visualCheck = visual.result?.result?.value
              const validFilter =
                visualCheck?.visualMode === 'negative'
                  ? visualCheck.filter === 'none'
                  : visualCheck?.filter?.includes('#blur')
              if (!validFilter) {
                throw new Error(
                  `unexpected vibrant SVG filter state: ${JSON.stringify(visualCheck)}`,
                )
              }
              console.info(
                `visual ${visualCheck.visualMode}: backdrop-filter=${visualCheck.filter}`,
              )
              const image = await send('Page.captureScreenshot', {
                format: 'png',
                captureBeyondViewport: false,
              })
              await writeFile(screenshot, Buffer.from(image.result.data, 'base64'))
            }
            ws.close()
            return { elapsedMs: performance.now() - start, appPath }
          }
          await delay(50)
        }
        ws.close()
      }
    } catch (error) {
      if (verbose)
        console.error(
          `CDP probe ${port}: ${error instanceof Error ? error.message : String(error)}`,
        )
      await delay(50)
    }
    await delay(50)
  }
  throw new Error(
    `Timed out waiting for #poi and visible main panels; target=${lastTarget}; app.getAppPath()=${lastAppPath}; page=${lastPage}`,
  )
}

if (!asar && !app && !executable) {
  console.error(
    'Use --asar=PATH, --app=PATH, and/or --electron=PATH --app-asar=PATH [--launcher=PATH] [--runs=5] [--output=DIR]',
  )
  process.exitCode = 2
}
