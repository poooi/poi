/**
 * Browser replacement for `node-fetch`. Components that use it are making
 * remote requests; route them through the page's real `fetch` so tests can
 * stub it with `beforeEach` when a response is needed.
 */
const fetchShim = (...args: Parameters<typeof fetch>): ReturnType<typeof fetch> =>
  globalThis.fetch(...args)

export const Headers = globalThis.Headers
export const Request = globalThis.Request
export const Response = globalThis.Response
export const FormData = globalThis.FormData

export default fetchShim
