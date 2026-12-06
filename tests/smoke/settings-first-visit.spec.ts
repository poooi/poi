import { expect, it } from 'vitest'

import { withElectron } from './electron-launcher'

const readCacheState = `(() => {
  const keys = Object.keys(require.cache).map((key) =>
    key.split(String.fromCharCode(92)).join('/'),
  )
  const has = (part) => keys.some((key) => key.includes(part))
  return {
    settings: has('/views/components/settings/index.'),
    common: has('/views/components/settings/main/index.'),
    display: has('/views/components/settings/display/index.'),
    about: has('/views/components/settings/about/index.'),
    plugins: has('/views/components/settings/plugin/index.'),
    network: has('/views/components/settings/network/index.'),
    npmPackageArg: has('/npm-package-arg/lib/npa.js'),
  }
})()`

it('mounts settings on first visit from the tab key and programmatic entry', async () => {
  await withElectron(async (page) => {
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
    const state = async (): Promise<Record<string, boolean>> =>
      // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
      (await evaluate(readCacheState)) as Record<string, boolean>

    // Plugin discovery is a startup concern and must happen before settings is opened.
    await page.getByRole('tab', { name: 'Smoke Fixture', exact: true }).waitFor({ timeout: 30_000 })

    expect(await state()).toEqual({
      settings: false,
      common: false,
      display: false,
      about: false,
      plugins: false,
      network: false,
      npmPackageArg: false,
    })

    await expect.poll(async () => evaluate('typeof window.openSettings === "function"')).toBe(true)

    // Programmatic entry dispatches the same "settings" tab key as the tab click.
    await evaluate('window.openSettings()')
    await page.locator('.settings-view-tabs').waitFor({ timeout: 10_000 })

    const opened = await state()
    expect(opened).toMatchObject({
      settings: true,
      common: true,
      display: false,
      about: false,
      plugins: false,
      network: false,
      npmPackageArg: false,
    })

    // Subpages still load on their own first visit (Display has no network I/O).
    await page.locator('.settings-view-tabs [role="tab"]').nth(2).click()
    await expect.poll(async () => (await state()).display).toBe(true)

    // Leave settings, then reopen through the real tab key.
    await page.locator('.top-nav [role="tab"]').first().click()
    await page.locator('.top-nav [role="tab"]').last().click()
    await page.locator('.settings-view-tabs').waitFor({ timeout: 10_000 })

    const reopened = await state()
    expect(reopened).toMatchObject({
      settings: true,
      common: true,
      display: true,
      network: false,
    })
  })
})

it('loads the welcome settings only when the first-run dialog is shown', async () => {
  await withElectron(
    async (page) => {
      await page.getByText('提督 [尚未登录]', { exact: true }).waitFor({ timeout: 30_000 })

      const cdp = await page.context().newCDPSession(page)
      const hasNetwork = async (): Promise<boolean> => {
        const { result } = await cdp.send('Runtime.evaluate', {
          expression: `Object.keys(require.cache).some((key) =>
            key.split(String.fromCharCode(92)).join('/').includes('/views/components/settings/network/index.'),
          )`,
          returnByValue: true,
        })
        return Boolean(result.value)
      }

      // Ordinary startup has not pulled the welcome settings in.
      expect(await hasNetwork()).toBe(false)

      // The first-run dialog still appears and then uses them.
      await page.locator('[role="dialog"]').waitFor({ timeout: 15_000 })
      await expect.poll(hasNetwork).toBe(true)
    },
    { lastVersion: '0.0.0' },
  )
})
