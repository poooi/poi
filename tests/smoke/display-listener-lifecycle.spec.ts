import { expect, it } from 'vitest'

import { withElectron } from './electron-launcher'

interface DisplaySize {
  height: number
  width: number
}

const readDisplaySize = `(() => {
  const displays = require('electron').ipcRenderer.sendSync('displays::get-all')
  return {
    height: Math.max(...displays.map((display) => display.bounds.height)),
    width: Math.max(...displays.map((display) => display.bounds.width)),
  }
})()`

const readDefaultWidths = `(() => {
  const widths = window.__poiSmokeDefaultWidths
  return Array.isArray(widths) ? widths : []
})()`

it('keeps main-process display listeners after the welcome dialog closes', async () => {
  await withElectron(
    async (page, app) => {
      await page.getByText('提督 [尚未登录]', { exact: true }).waitFor({ timeout: 30_000 })

      const cdp = await page.context().newCDPSession(page)
      const evaluate = async (expression: string): Promise<unknown> => {
        const { result, exceptionDetails } = await cdp.send('Runtime.evaluate', {
          expression,
          returnByValue: true,
        })
        if (exceptionDetails) {
          throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text)
        }
        return result.value
      }
      const rendererListenerCount = async (): Promise<number> =>
        Number(
          await evaluate(`require('electron').ipcRenderer.listenerCount('screen-status-changed')`),
        )

      // The first-run dialog mounts ResolutionConfig in its Quick settings panel.
      const welcome = page.locator('[role="dialog"]')
      await welcome.waitFor({ timeout: 15_000 })
      await welcome
        .getByText('游戏分辨率', { exact: true })
        .waitFor({ state: 'attached', timeout: 10_000 })
      await welcome.getByRole('button', { name: '好的', exact: true }).click()
      await welcome.waitFor({ state: 'detached', timeout: 10_000 })

      // The closed welcome dialog removes exactly its own renderer callback.
      await expect.poll(rendererListenerCount, { timeout: 10_000 }).toBe(0)
      // Round-trip through IPC so a baseline cleanup message reaches the main
      // process before the main-process listeners are counted.
      await evaluate(`require('electron').ipcRenderer.sendSync('displays::get-all')`)

      const screenListenerCounts = () =>
        app.evaluate(({ screen }) => ({
          added: screen.listenerCount('display-added'),
          metrics: screen.listenerCount('display-metrics-changed'),
          removed: screen.listenerCount('display-removed'),
        }))

      // Closing the welcome dialog must not unbind the main-process screen
      // listeners; the display settings page opens later and relies on them.
      expect(await screenListenerCounts()).toEqual({ added: 1, metrics: 1, removed: 1 })

      // Watch ResolutionConfig's real poi.webview.width defaults while still
      // running the original implementation.
      await evaluate(`(() => {
        const widths = []
        const original = window.config.setDefault
        window.config.setDefault = function (path, value) {
          if (path === 'poi.webview.width') widths.push(value)
          return original(path, value)
        }
        window.__poiSmokeDefaultWidths = widths
        return true
      })()`)

      await expect
        .poll(async () => evaluate('typeof window.openSettings === "function"'))
        .toBe(true)
      await evaluate('window.openSettings()')
      await page.locator('.settings-view-tabs').waitFor({ timeout: 10_000 })

      // The component seeds its screen size from the same aggregate. Ensure the
      // first simulated event changes at least one of the two numbers.
      // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
      const initialSize = (await evaluate(readDisplaySize)) as DisplaySize
      const smallSize: DisplaySize = { width: 1024, height: 768 }
      if (initialSize.width === smallSize.width && initialSize.height === smallSize.height) {
        smallSize.height -= 1
      }

      await page.locator('.settings-view-tabs [role="tab"]').nth(2).click()
      await page.getByText('游戏分辨率', { exact: true }).waitFor({ timeout: 10_000 })

      // The settings page mounts exactly one subscription; the main-process
      // listeners are neither missing nor stacked.
      await expect.poll(rendererListenerCount).toBe(1)
      expect(await screenListenerCounts()).toEqual({ added: 1, metrics: 1, removed: 1 })

      const defaultWidths = async (): Promise<unknown[]> =>
        // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
        (await evaluate(readDefaultWidths)) as unknown[]

      // Wait for the initial mount effect to initialize poi.webview.width.
      await expect
        .poll(async () => (await defaultWidths()).length, { timeout: 10_000 })
        .toBeGreaterThan(0)

      const emitDisplayChange = (size: DisplaySize) =>
        app.evaluate(({ screen }, { height, width }) => {
          const original = screen.getAllDisplays
          const [source] = screen.getAllDisplays()
          const display = { ...source, bounds: { ...source.bounds, height, width } }
          try {
            screen.getAllDisplays = () => [display]
            // A real main-process screen event, not a renderer-side fake.
            screen.emit('display-metrics-changed')
          } finally {
            screen.getAllDisplays = original
          }
        }, size)

      const latestWidth = async (): Promise<unknown> => (await defaultWidths()).at(-1)

      // The small display chooses the 800 px default ...
      await evaluate('window.__poiSmokeDefaultWidths.length = 0')
      await emitDisplayChange(smallSize)
      await expect.poll(latestWidth, { timeout: 10_000 }).toBe(800)

      // ... and the next real event changes it to 1200 for the large display.
      await evaluate('window.__poiSmokeDefaultWidths.length = 0')
      await emitDisplayChange({ width: 2560, height: 1440 })
      await expect.poll(latestWidth, { timeout: 10_000 }).toBe(1200)
    },
    { lastVersion: '0.0.0' },
  )
})
