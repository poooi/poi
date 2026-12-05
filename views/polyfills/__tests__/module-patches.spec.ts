import { Module, createRequire } from 'module'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { installModulePatches } from '../module-patches'

const nodeRequire = createRequire(import.meta.url)
const originalLoad = Reflect.get(Module, '_load')
const touched = new Set<Record<string, unknown>>()

const markPatched = (request: string) => () => {
  const exports: Record<string, unknown> = nodeRequire(request)
  exports.__modulePatchProbe = true
  touched.add(exports)
}

let restore: (() => void) | undefined

afterEach(() => {
  restore?.()
  restore = undefined
  for (const exports of touched) delete exports.__modulePatchProbe
  touched.clear()
  vi.restoreAllMocks()
})

describe('plugin module patches', () => {
  it('patches before the first require returns and restores after every package is seen', () => {
    const patches: string[] = []
    const record = (request: string) => () => {
      patches.push(request)
      markPatched(request)()
    }

    restore = installModulePatches({
      'react-window': record('react-window'),
      reselect: record('reselect'),
    })
    const installedLoad = Reflect.get(Module, '_load')
    expect(installedLoad).not.toBe(originalLoad)

    const reactWindow: Record<string, unknown> = nodeRequire('react-window')
    expect(patches).toEqual(['react-window'])
    expect(reactWindow.__modulePatchProbe).toBe(true)
    expect(Reflect.get(Module, '_load')).toBe(installedLoad)

    const reselect: Record<string, unknown> = nodeRequire('reselect')
    expect(patches).toEqual(['react-window', 'reselect'])
    expect(reselect.__modulePatchProbe).toBe(true)
    expect(Reflect.get(Module, '_load')).toBe(originalLoad)
  })

  it('applies a patch only once', () => {
    const patches: string[] = []
    restore = installModulePatches({ 'react-window': () => patches.push('react-window') })

    nodeRequire('react-window')
    nodeRequire('react-window')

    expect(patches).toEqual(['react-window'])
    expect(Reflect.get(Module, '_load')).toBe(originalLoad)
  })

  it('keeps the original exports when a patch throws', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    restore = installModulePatches({
      reselect: () => {
        throw new Error('patch failed')
      },
    })

    const reselect: Record<string, unknown> = nodeRequire('reselect')
    expect(reselect.createSelector).toBeTypeOf('function')
    expect(consoleError).toHaveBeenCalledWith(
      '[plugin-compat] failed to patch reselect',
      expect.any(Error),
    )
    expect(Reflect.get(Module, '_load')).toBe(originalLoad)
  })

  it('does not overwrite a loader installed after it', () => {
    const patches: string[] = []
    restore = installModulePatches({ 'react-window': () => patches.push('react-window') })
    const ownLoad = Reflect.get(Module, '_load')
    const laterLoad = function (
      this: unknown,
      request: string,
      parent: NodeModule | undefined,
      isMain: boolean,
    ) {
      return Reflect.apply(ownLoad, this, [request, parent, isMain])
    }
    Reflect.set(Module, '_load', laterLoad)

    try {
      nodeRequire('react-window')
      expect(patches).toEqual(['react-window'])
      expect(Reflect.get(Module, '_load')).toBe(laterLoad)

      restore()
      restore = undefined
      expect(Reflect.get(Module, '_load')).toBe(laterLoad)
    } finally {
      Reflect.set(Module, '_load', originalLoad)
    }
    expect(Reflect.get(Module, '_load')).toBe(originalLoad)
  })

  it('leaves unseen packages untouched after an explicit restore', () => {
    const patches: string[] = []
    restore = installModulePatches({
      'react-window': () => patches.push('react-window'),
      reselect: () => patches.push('reselect'),
    })

    restore()
    restore = undefined
    nodeRequire('react-window')
    nodeRequire('reselect')

    expect(patches).toEqual([])
    expect(Reflect.get(Module, '_load')).toBe(originalLoad)
  })
})
