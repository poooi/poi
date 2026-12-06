import { error } from './utils'

export interface DeferredMainServices {
  initializeTray: () => void
  registerShortcuts: () => void
  createPlatformShortcuts?: () => void
  initializeTouchbar?: () => void
  initializeAnalytics?: () => void
}

const runTask = (name: string, task: (() => void) | undefined) => {
  if (!task) {
    return
  }

  try {
    task()
  } catch (e) {
    // A failed optional service must not keep the remaining startup work from
    // running. Report it through the same main-process error path as before.
    error(`Failed to initialize ${name}`, e)
  }
}

export const runDeferredMainServices = (services: DeferredMainServices) => {
  runTask('tray', services.initializeTray)
  runTask('shortcuts', services.registerShortcuts)
  runTask('platform shortcuts', services.createPlatformShortcuts)
  runTask('touchbar', services.initializeTouchbar)
  runTask('analytics', services.initializeAnalytics)
}

/**
 * This work is optional for the first window, so schedule it on the next turn
 * after `loadURL()` has handed navigation to Electron.
 */
export const scheduleDeferredMainServices = (
  services: DeferredMainServices,
  schedule: (callback: () => void) => unknown = setImmediate,
) => {
  schedule(() => runDeferredMainServices(services))
}
