// redux-observers ships types/index.d.ts but its package.json has no `types` field, so
// TypeScript cannot find them. This ambient declaration covers the APIs poi uses.
// It must stay a script (no top-level import/export): a top-level import would turn
// `declare module` into an augmentation, which fails when the module itself is untyped.
declare module 'redux-observers' {
  import type { Dispatch, Store, Unsubscribe } from 'redux'

  export interface Options {
    skipInitialCall?: boolean
    equals?: (a: unknown, b: unknown) => boolean
  }

  export type Mapper<S, T> = (state: S) => T

  export type Dispatcher<T> = (dispatch: Dispatch, current: T, previous?: T) => void

  // Opaque: poi only passes observers from `observer()` on to `observe()`.
  const observerBrand: unique symbol
  export interface Observer {
    readonly [observerBrand]: true
  }

  export function observer<S, T>(
    mapper: Mapper<S, T>,
    dispatcher: Dispatcher<T>,
    locals?: Options,
  ): Observer

  export function observe(store: Store, observers: Observer[], globals?: Options): Unsubscribe
}
