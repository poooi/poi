import { error } from './utils'

export interface DeferredMainServices {
  registerShortcuts: () => void
  createPlatformShortcuts?: () => void
  initializeTouchbar?: () => void
  initializeAnalytics?: () => void
  initializeMcpServer?: () => void
}

/**
 * Run one optional service without letting its failure stop the remaining
 * startup work. Report it through the same main-process error path as before.
 */
export const runMainService = (name: string, task: (() => void) | undefined) => {
  if (!task) {
    return
  }

  try {
    task()
  } catch (e) {
    error(`Failed to initialize ${name}`, e)
  }
}

export const runDeferredMainServices = (services: DeferredMainServices) => {
  runMainService('shortcuts', services.registerShortcuts)
  runMainService('platform shortcuts', services.createPlatformShortcuts)
  runMainService('touchbar', services.initializeTouchbar)
  runMainService('analytics', services.initializeAnalytics)
  runMainService('MCP server', services.initializeMcpServer)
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
