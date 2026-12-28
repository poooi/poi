import type * as BlueprintCoreModule from '@blueprintjs/core'
import type * as BlueprintIcons from '@blueprintjs/icons'
import type * as ReactModule from 'react'
import type * as ReactDOMServerModule from 'react-dom/server'

import { Module, createRequire } from 'module'
import path from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'

interface IconDataModule {
  BlueprintIcons_16: Record<string, string>
}

interface PathLeafModule {
  default: string[]
}

interface ComponentLeafModule {
  [name: string]: unknown
}

const nodeRequire = createRequire(import.meta.url)
const iconsRoot = path.dirname(nodeRequire.resolve('@blueprintjs/icons/package.json'))
const coreRoot = path.dirname(nodeRequire.resolve('@blueprintjs/core/package.json'))
const patchPath = nodeRequire.resolve('../../lib/lazy-blueprint-icons.js')

const normalize = (filename: string) => filename.replace(/\\/g, '/')
const iconsPath = (...parts: string[]) => path.join(iconsRoot, 'lib', 'cjs', 'generated', ...parts)

const resetBlueprintModules = () => {
  const roots = [iconsRoot, coreRoot].map((root) => `${normalize(root)}/`)
  for (const filename of Object.keys(nodeRequire.cache)) {
    const normalized = normalize(filename)
    if (filename === patchPath || roots.some((root) => normalized.startsWith(root))) {
      delete nodeRequire.cache[filename]
    }
  }
}

const loadIcons = (): typeof BlueprintIcons => {
  nodeRequire('../../lib/lazy-blueprint-icons.js')
  return nodeRequire('@blueprintjs/icons')
}

const cachedLeaves = (directory: string) => {
  const prefix = `${normalize(directory)}/`
  return Object.keys(nodeRequire.cache)
    .map(normalize)
    .filter(
      (filename) =>
        filename.startsWith(prefix) && filename.endsWith('.js') && !filename.endsWith('/index.js'),
    )
}

const pathLeaf = (size: '16px' | '20px', name: string): PathLeafModule =>
  nodeRequire(iconsPath(size, 'paths', `${name}.js`))

const componentLeaf = (name: string): ComponentLeafModule =>
  nodeRequire(iconsPath('components', `${name}.js`))

describe('lazy Blueprint icon indexes', () => {
  beforeEach(resetBlueprintModules)

  it('seeds the host indexes without replacing the loader or scanning the catalog', () => {
    const originalLoad = Reflect.get(Module, '_load')
    const icons = loadIcons()

    expect(Reflect.get(Module, '_load')).toBe(originalLoad)
    const cache = Object.keys(nodeRequire.cache).map(normalize)
    expect(cache).toContain(normalize(iconsPath('index.js')))
    expect(cache).toContain(normalize(iconsPath('16px', 'paths', 'index.js')))
    expect(cache).toContain(normalize(iconsPath('20px', 'paths', 'index.js')))
    expect(cachedLeaves(iconsPath('16px', 'paths'))).toHaveLength(0)
    expect(cachedLeaves(iconsPath('20px', 'paths'))).toHaveLength(0)
    expect(cachedLeaves(iconsPath('components'))).toHaveLength(0)

    const add16 = icons.IconSvgPaths16.AddApplication
    expect(add16).toBe(pathLeaf('16px', 'add-application').default)
    expect(cachedLeaves(iconsPath('16px', 'paths'))).toEqual([
      normalize(iconsPath('16px', 'paths', 'add-application.js')),
    ])
    expect(cachedLeaves(iconsPath('20px', 'paths'))).toHaveLength(0)

    const add20 = icons.IconSvgPaths20.AddApplication
    expect(add20).toBe(pathLeaf('20px', 'add-application').default)
    expect(cachedLeaves(iconsPath('20px', 'paths'))).toEqual([
      normalize(iconsPath('20px', 'paths', 'add-application.js')),
    ])

    const addComponent = icons.AddApplication
    expect(addComponent).toBe(componentLeaf('add-application').AddApplication)
    expect(cachedLeaves(iconsPath('components'))).toEqual([
      normalize(iconsPath('components', 'add-application.js')),
    ])

    const generated = nodeRequire.cache[iconsPath('index.js')]
    delete nodeRequire.cache[patchPath]
    nodeRequire('../../lib/lazy-blueprint-icons.js')
    expect(nodeRequire.cache[iconsPath('index.js')]).toBe(generated)
  })

  it('keeps an index that was already loaded before the shim intact', () => {
    const pathIndex = iconsPath('16px', 'paths', 'index.js')
    const loaded = nodeRequire('@blueprintjs/icons/lib/cjs/generated/16px/paths')
    const cached = nodeRequire.cache[pathIndex]
    expect(cached?.exports).toBe(loaded)

    nodeRequire('../../lib/lazy-blueprint-icons.js')
    expect(nodeRequire.cache[pathIndex]).toBe(cached)
  })

  it('keeps the icon-font fallback until the upstream split loader loads one path', async () => {
    const React: typeof ReactModule = nodeRequire('react')
    const ReactDOMServer: typeof ReactDOMServerModule = nodeRequire('react-dom/server')
    const icons = loadIcons()
    const core: typeof BlueprintCoreModule = nodeRequire('@blueprintjs/core')
    const render = () =>
      ReactDOMServer.renderToStaticMarkup(React.createElement(core.Icon, { icon: 'add' }))

    expect(render()).toContain('data-icon="add"')
    expect(render()).not.toContain('<svg')
    expect(cachedLeaves(iconsPath('16px', 'paths'))).toHaveLength(0)

    await icons.Icons.load('add', icons.IconSize.STANDARD)

    expect(icons.Icons.getPaths('add', icons.IconSize.STANDARD)).toBe(
      pathLeaf('16px', 'add').default,
    )
    expect(render()).toContain('<svg')
    expect(render()).toContain('data-icon="add"')
    expect(cachedLeaves(iconsPath('16px', 'paths'))).toEqual([
      normalize(iconsPath('16px', 'paths', 'add.js')),
    ])
    expect(cachedLeaves(iconsPath('20px', 'paths'))).toHaveLength(0)
    // @blueprintjs/core itself renders a handful of component icons eagerly.
    expect(cachedLeaves(iconsPath('components')).length).toBeLessThan(20)
    expect(cachedLeaves(iconsPath('components'))).not.toContain(
      normalize(iconsPath('components', 'add-application.js')),
    )
  })

  it('preserves every generated path and component export, including aliases', () => {
    const icons = loadIcons()
    const iconData: IconDataModule = nodeRequire(iconsPath('16px', 'blueprint-icons-16.js'))
    const entries = Object.entries(iconData.BlueprintIcons_16)

    for (const [name, kebabName] of entries) {
      expect(Reflect.get(icons.IconSvgPaths16, name)).toBe(pathLeaf('16px', kebabName).default)
      expect(Reflect.get(icons.IconSvgPaths20, name)).toBe(pathLeaf('20px', kebabName).default)
      expect(Reflect.get(icons, name)).toBe(componentLeaf(kebabName)[name])
    }

    const nameByKebabName = new Map(entries.map(([name, kebabName]) => [kebabName, name]))
    const getIconPaths = (name: string, size: number) =>
      Reflect.apply(icons.getIconPaths, icons, [name, size])
    const iconNames: Record<string, string> = icons.IconNames

    expect(iconNames.ADD_APPLICATION).toBe('add-application')
    expect(iconNames.AddApplication).toBe('add-application')
    for (const [alias, kebabName] of Object.entries(iconNames)) {
      const name = nameByKebabName.get(kebabName)
      expect(name).toBeDefined()
      if (name === undefined) continue
      expect(getIconPaths(alias, icons.IconSize.STANDARD)).toBe(
        Reflect.get(icons.IconSvgPaths16, name),
      )
      expect(getIconPaths(alias, icons.IconSize.LARGE)).toBe(
        Reflect.get(icons.IconSvgPaths20, name),
      )
    }
  }, 60_000)
})
