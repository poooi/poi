/**
 * Legacy plugin compatibility patches used to be imported eagerly from
 * views/env, which loaded react-bootstrap/react-window even when no plugin
 * needed them. Install a one-shot loader hook instead: the first require of a
 * patched package runs the same host-side patch module views/env used to load
 * eagerly, and the hook removes itself once every package has been seen.
 *
 * Each patch module keeps patching poi's own resolved package, exactly as
 * before. A private copy bundled by a plugin is left alone and does not stop
 * the host copy from being patched when it is requested first.
 */

type ModuleLoad = (
  this: unknown,
  request: string,
  parent: NodeModule | undefined,
  isMain: boolean,
) => unknown

type ModuleInternals = {
  _load: ModuleLoad
}

type Patch = () => void

const nodeModule: ModuleInternals = require('module')

const PATCHES: Record<string, Patch> = {
  'react-bootstrap': () => void require('./react-bootstrap'),
  'react-i18next': () => void require('./react-i18next'),
  'react-virtualized-auto-sizer': () => void require('./react-virtualized-auto-sizer'),
  'react-window': () => void require('./react-window'),
  reselect: () => void require('./reselect'),
}

export const installModulePatches = (patches: Record<string, Patch>): (() => void) => {
  const pending = new Set(Object.keys(patches))
  if (pending.size === 0) return () => {}

  const originalLoad: ModuleLoad = Reflect.get(nodeModule, '_load')
  let installed = true

  const restore = () => {
    if (!installed) return
    installed = false
    // Another module may have installed a loader after us. Never overwrite
    // that wrapper; our hook is a harmless pass-through once it is idle.
    if (Reflect.get(nodeModule, '_load') === load) {
      Reflect.set(nodeModule, '_load', originalLoad)
    }
  }

  const load: ModuleLoad = function (request, parent, isMain) {
    const exports = originalLoad.call(this, request, parent, isMain)

    if (pending.delete(request)) {
      try {
        patches[request]?.()
      } catch (error) {
        console.error(`[plugin-compat] failed to patch ${request}`, error)
      }
      if (pending.size === 0) restore()
    }

    return exports
  }

  Reflect.set(nodeModule, '_load', load)
  return restore
}

export const installPluginModulePatches = (): (() => void) => installModulePatches(PATCHES)
