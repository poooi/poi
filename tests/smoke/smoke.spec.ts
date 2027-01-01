import { expect, it } from 'vitest'

import { withElectron } from './electron-launcher'

it('boots poi and opens a plugin backed by the host Redux store', async () => {
  await withElectron(async (page, app) => {
    await page.getByText('提督 [尚未登录]', { exact: true }).waitFor({ timeout: 30_000 })

    // poi disables window.eval(), which Playwright's locator.evaluate() uses.
    const cdp = await page.context().newCDPSession(page)
    await expect
      .poll(async () => {
        const { result, exceptionDetails } = await cdp.send('Runtime.evaluate', {
          expression: `(() => {
            const tab = document.querySelector('.top-nav [role="tab"][aria-selected="true"]')
            const icon = document.querySelector('.main-view .material-container img.material-icon')
            return {
              tabDisplay: tab && getComputedStyle(tab).display,
              decodedResource: icon instanceof HTMLImageElement &&
                icon.currentSrc.startsWith('file:') && icon.complete && icon.naturalWidth > 0,
            }
          })()`,
          returnByValue: true,
        })
        if (exceptionDetails)
          throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text)
        return result.value
      })
      .toEqual({ tabDisplay: 'flex', decodedResource: true })

    const startupCompatCache = await cdp.send('Runtime.evaluate', {
      expression: `(() => {
        const keys = Object.keys(require.cache)
        const normalized = keys.map((item) => item.split(String.fromCharCode(92)).join('/'))
        const isPackEntry = (item) =>
          (item.includes('/@fortawesome/free-solid-svg-icons/') ||
            item.includes('/@fortawesome/free-regular-svg-icons/') ||
            item.includes('/@fortawesome/free-brands-svg-icons/')) &&
          item.endsWith('/index.js')
        return {
          reactBootstrap: normalized.some((item) => item.includes('/react-bootstrap/')),
          fontAwesomePacks: normalized.filter(isPackEntry).length,
        }
      })()`,
      returnByValue: true,
    })
    if (startupCompatCache.exceptionDetails) {
      throw new Error(
        startupCompatCache.exceptionDetails.exception?.description ??
          startupCompatCache.exceptionDetails.text,
      )
    }
    // Ordinary startup must not pull the plugin-compat packages or FontAwesome
    // aggregate packs. Missing live host inputs (for example plugin metadata)
    // fail here even if the static icon scan does not know about them.
    expect(startupCompatCache.result.value).toEqual({
      reactBootstrap: false,
      fontAwesomePacks: 0,
    })

    await page.getByRole('tab', { name: 'Smoke Fixture', exact: true }).click()
    await page.getByText('Resources: []', { exact: true }).waitFor()

    const iconModules = await cdp.send('Runtime.evaluate', {
      expression: `(() => {
        const count = (kind) =>
          Object.keys(require.cache).filter((filename) => {
            const normalized = filename.split(String.fromCharCode(92)).join('/')
            return (
              normalized.includes('/@blueprintjs/icons/lib/cjs/generated/' + kind + '/') &&
              normalized.endsWith('.js')
            )
          }).length
        return {
          paths: count('16px/paths') + count('20px/paths'),
          components: count('components'),
        }
      })()`,
      returnByValue: true,
    })
    if (iconModules.exceptionDetails) {
      throw new Error(
        iconModules.exceptionDetails.exception?.description ?? iconModules.exceptionDetails.text,
      )
    }
    // Upstream eagerly loads 1,412 path and 705 component modules. Keep generous
    // headroom for routine UI additions while failing if the views/env hook is lost.
    expect(iconModules.result.value).toEqual({
      paths: expect.any(Number),
      components: expect.any(Number),
    })
    expect(iconModules.result.value.paths).toBeLessThan(200)
    expect(iconModules.result.value.components).toBeLessThan(200)

    // Compiled/packaged hosts and this JS-only plugin must never load Babel.
    // Development still needs it to compile the host sources.
    if (process.env.POI_SMOKE_TARGET !== 'dev') {
      const babelCore = await cdp.send('Runtime.evaluate', {
        expression: `Object.keys(require.cache).some((filename) => filename.split(String.fromCharCode(92)).join('/').includes('/@babel/core/'))`,
        returnByValue: true,
      })
      if (babelCore.exceptionDetails) {
        throw new Error(
          babelCore.exceptionDetails.exception?.description ?? babelCore.exceptionDetails.text,
        )
      }
      expect(babelCore.result.value).toBe(false)

      // Compiled hosts read the generated questgoal2.json; CSON (and the
      // CoffeeScript parser it pulls in) must stay off the renderer startup path.
      const cson = await cdp.send('Runtime.evaluate', {
        expression: `Object.keys(require.cache).some((filename) => filename.split(String.fromCharCode(92)).join('/').includes('/node_modules/cson/'))`,
        returnByValue: true,
      })
      if (cson.exceptionDetails) {
        throw new Error(cson.exceptionDetails.exception?.description ?? cson.exceptionDetails.text)
      }
      expect(cson.result.value).toBe(false)

      // Ordinary startup must not load the updater dependencies in the main
      // process either. They only come in when a Windows download starts.
      const mainCache = await app.evaluate(() => {
        const moduleBuiltin = process.getBuiltinModule('module')
        const required = moduleBuiltin.createRequire(`${process.cwd()}/`)
        return Object.keys(required.cache).map((key) =>
          key.split(String.fromCharCode(92)).join('/'),
        )
      })
      expect(
        mainCache.filter(
          (key) => key.includes('/electron-updater/') || key.includes('/electron-log/'),
        ),
      ).toEqual([])

      // The main window's top frame is authorized to read the initial snapshot.
      const snapshot = await cdp.send('Runtime.evaluate', {
        expression: `require('electron').ipcRenderer.invoke('updater::get-snapshot')`,
        awaitPromise: true,
        returnByValue: true,
      })
      if (snapshot.exceptionDetails) {
        throw new Error(
          snapshot.exceptionDetails.exception?.description ?? snapshot.exceptionDetails.text,
        )
      }
      expect(snapshot.result.value).toEqual({
        bytesPerSecond: 0,
        percent: 0,
        total: 0,
        transferred: 0,
        downloaded: false,
      })
    }

    // The fixture's main entry is JS. Loading its .es dependency now proves the
    // lifecycle installed the lazy hook before the plugin was enabled. If that
    // registration is removed, this require fails or the legacy export breaks.
    await page.getByRole('button', { name: 'Load legacy .es', exact: true }).click()
    await page.getByText('Legacy: lazy .es loaded', { exact: true }).waitFor()
  })
})
