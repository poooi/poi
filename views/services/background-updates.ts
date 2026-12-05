import { getStore, dispatch } from 'views/create-store'
import { updateFcd, updateWctfDb } from 'views/services/fcd-wctf-update'

/**
 * Startup entry for the FCD / WctfDB refresh that used to be a side effect of
 * mounting Settings → About. It is started from the shell mount effect after the
 * first paint and keeps its own delay, so it never delays the initial panels and
 * does not depend on Settings being opened.
 */
export const BACKGROUND_UPDATE_DELAY_MS = 5000

let started = false

const logFailure = (name: string, error: unknown): void => {
  console.error(`[${name}]`, error instanceof Error ? error.stack : error)
}

export async function runBackgroundUpdates(): Promise<void> {
  await Promise.all([
    updateFcd(dispatch, { version: getStore('fcd.version') ?? {} }).catch((error) =>
      logFailure('fcd-update', error),
    ),
    (async () => {
      await updateWctfDb(dispatch, {
        version: () => String(getStore('wctf.version') ?? '0.0.0'),
      })
    })().catch((error) => logFailure('wctf-db-update', error)),
  ])
}

export function startBackgroundUpdateService(delayMs: number = BACKGROUND_UPDATE_DELAY_MS): void {
  if (started) return
  started = true
  setTimeout(() => {
    void runBackgroundUpdates()
  }, delayMs)
}

export function resetBackgroundUpdateServiceForTests(): void {
  started = false
}
