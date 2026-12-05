import type * as RemoteUtils from 'lib/utils'

import * as remote from '@electron/remote'

/**
 * Copies a main-process value into the renderer as one JSON snapshot.
 *
 * Values returned by `@electron/remote` are lazy proxies. Recursively walking
 * one (for example with `cloneDeep`) crosses the remote bridge once per
 * property, while sending the proxy to a main-process `JSON.stringify` lets
 * the main process traverse its own object and return a single serialized
 * value. Only use this for JSON-compatible data; live handles such as `Tray`,
 * `BrowserWindow` and functions must stay remote proxies.
 */
export function remoteSnapshot<T>(value: T): T {
  const { remoteStringify }: typeof RemoteUtils = remote.require('./lib/utils')
  const snapshot: unknown = JSON.parse(remoteStringify(value))
  // JSON is the transport boundary; the caller owns the shape of the value it passed in.
  // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
  return snapshot as T
}
