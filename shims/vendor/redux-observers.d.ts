import type { Store } from 'redux'

declare module 'redux-observers' {
  type Selector<S, T> = (state: S) => T
  type Handler<T> = (dispatch: Store['dispatch'], current: T, previous?: T) => void
  type Observer = unknown

  interface Options {
    skipInitialCall?: boolean
    equals?: (a: unknown, b: unknown) => boolean
  }

  export function observer<S>(handler: Handler<S>, locals?: Options): Observer
  export function observer<S, T>(
    selector: Selector<S, T>,
    handler: Handler<T>,
    locals?: Options,
  ): Observer

  export function observe(store: Store, observers: Observer[], options?: Options): void
  export function shallowEquals(a: unknown, b: unknown): boolean
}
