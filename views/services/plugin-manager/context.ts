/**
 * The context poi passes to a plugin's lifecycle hooks:
 * `pluginDidLoad(context)` and `pluginWillUnload(context)`.
 *
 * Everything registered through it is undone when the plugin unloads, so a
 * plugin no longer has to remember to remove each listener itself:
 *
 * ```js
 * export const pluginDidLoad = ({ signal, onDispose }) => {
 *   window.addEventListener('game.response', handleResponse, { signal })
 *   onDispose(store.subscribe(handleStoreChange))
 * }
 * ```
 *
 * Hooks written before the context existed ignore the argument and keep working.
 */
export interface PluginContext {
  readonly packageName: string
  /**
   * Aborted when the plugin unloads. Pass it to `addEventListener`, `fetch`,
   * `AbortSignal.any` and other APIs that accept a signal.
   */
  readonly signal: AbortSignal
  /**
   * Run `dispose` when the plugin unloads, after `pluginWillUnload`. Disposers
   * run in reverse order of registration and may return a promise. One that
   * registers after unload has started runs right away.
   */
  onDispose(dispose: () => unknown): void
}

/**
 * How long poi waits for an async hook or disposer before going on. Unload
 * runs before a plugin's directory is replaced or removed, so a hook that
 * never settles must not block that forever.
 */
export const PLUGIN_HOOK_TIMEOUT_MS = 3000

const describe = (error: unknown): unknown => (error instanceof Error ? error.stack : error)

// A promise from a plugin may come from another realm or library, so check for
// `then` rather than `instanceof Promise`.
const isThenable = (value: unknown): value is PromiseLike<unknown> =>
  (typeof value === 'object' || typeof value === 'function') &&
  value !== null &&
  typeof Reflect.get(value, 'then') === 'function'

/**
 * Run a hook that may be async. Errors are logged, not thrown: one plugin's
 * failing hook must not stop poi from loading or unloading it. Resolves once
 * the hook settles, or after `timeoutMs`.
 */
export async function runPluginHook(
  packageName: string,
  name: string,
  hook: () => unknown,
  timeoutMs = PLUGIN_HOOK_TIMEOUT_MS,
): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const result = hook()
    if (!isThenable(result)) return
    const timedOut = Symbol('timeout')
    const settled = await Promise.race([
      Promise.resolve(result).then(
        () => undefined,
        (error: unknown) => {
          console.error(`[${packageName}] ${name} failed`, describe(error))
        },
      ),
      new Promise<typeof timedOut>((resolve) => {
        timer = setTimeout(() => resolve(timedOut), timeoutMs)
      }),
    ])
    if (settled === timedOut) {
      console.warn(`[${packageName}] ${name} did not settle within ${timeoutMs} ms; continuing`)
    }
  } catch (error) {
    console.error(`[${packageName}] ${name} failed`, describe(error))
  } finally {
    clearTimeout(timer)
  }
}

export interface PluginContextController {
  readonly context: PluginContext
  /** Abort the signal and run every disposer; safe to call more than once. */
  dispose(): Promise<void>
}

export function createPluginContext(packageName: string): PluginContextController {
  const controller = new AbortController()
  const disposers: Array<() => unknown> = []

  const context: PluginContext = Object.freeze({
    packageName,
    signal: controller.signal,
    onDispose(dispose: () => unknown) {
      if (typeof dispose !== 'function') return
      if (controller.signal.aborted) {
        void runPluginHook(packageName, 'disposer', dispose)
        return
      }
      disposers.push(dispose)
    },
  })

  return {
    context,
    async dispose() {
      if (controller.signal.aborted) return
      controller.abort()
      // Reverse order: undo the last thing set up first.
      for (const dispose of disposers.splice(0).reverse()) {
        await runPluginHook(packageName, 'disposer', dispose)
      }
    },
  }
}
