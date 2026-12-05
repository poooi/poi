/**
 * Browser replacement for views/env-parts/remote-snapshot.
 *
 * Storybook's config, CONST and layout fixtures are local plain objects, so a
 * structured clone provides the same detached snapshot without the Electron
 * remote bridge or node:v8. The shipping module keeps its Electron behavior.
 */
export function remoteSnapshot<T>(value: T): T {
  return structuredClone(value)
}

export function remoteConfigSnapshot<T>(value: T): T {
  return structuredClone(value)
}
