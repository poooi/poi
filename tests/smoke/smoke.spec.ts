import { expect, it } from 'vitest'

import { withElectron } from './electron-launcher'

it('boots poi and opens a plugin backed by the host Redux store', async () => {
  await withElectron(async (page) => {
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

    await page.getByRole('tab', { name: 'Smoke Fixture', exact: true }).click()
    await page.getByText('Resources: []', { exact: true }).waitFor()
  })
})
