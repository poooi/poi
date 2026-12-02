/**
 * Storybook network fixture for the settings data-update panels.
 *
 * `FCD` probes four mirrors for `meta.json` and logs a failure for every mirror
 * that does not answer. `WctfDB` queries the npm registry and warns when the
 * package metadata is missing. Those requests keep the real app's bundled data
 * current; they are not part of the UI behaviour the stories assert. Answer
 * them with deterministic payloads so unrelated stories never depend on CI
 * network access or emit a spurious "update failed" diagnostic.
 */
const FCD_META_PATTERN = /\/fcd\/meta\.json(?:\?.*)?$/
const WCTF_LATEST_PATTERN = /\/whocallsthefleet-database\/latest(?:\?.*)?$/

// Keep the DB on the version the story fixtures already expose, so the panel
// renders its "already current" state instead of trying to install a package.
export const STORY_WCTF_VERSION = '0.0.0'

const jsonResponse = (body: unknown): Response =>
  new Response(JSON.stringify(body), {
    headers: { 'Content-Type': 'application/json' },
    status: 200,
  })

const requestUrl = (input: RequestInfo | URL): string =>
  typeof input === 'string' ? input : input instanceof URL ? input.href : input.url

/**
 * Returns the fixture response for an update endpoint, or `undefined` when the
 * request should reach the real network. Stories that install their own fetch
 * stub can reuse this so the two paths stay in sync.
 */
export const storyUpdateResponse = (url: string): Response | undefined => {
  if (FCD_META_PATTERN.test(url)) return jsonResponse([])
  if (WCTF_LATEST_PATTERN.test(url)) {
    return jsonResponse({ version: STORY_WCTF_VERSION })
  }
  return undefined
}

let installed = false

export const installUpdateNetworkFixture = (): void => {
  if (installed) return
  installed = true

  const realFetch = globalThis.fetch.bind(globalThis)
  globalThis.fetch = (input, init) => {
    const response = storyUpdateResponse(requestUrl(input))
    return response ? Promise.resolve(response) : realFetch(input, init)
  }
}
