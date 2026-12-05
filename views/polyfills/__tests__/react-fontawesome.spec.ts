import type { IconDefinition } from '@fortawesome/fontawesome-svg-core'

import { findIconDefinition, library, parse } from '@fortawesome/fontawesome-svg-core'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import shim from '@skagami/react-fontawesome/shim'
import { execFileSync } from 'child_process'
import { readdirSync, readFileSync } from 'fs'
import { createRequire } from 'module'
import path from 'path'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { fileURLToPath } from 'url'
import { describe, expect, it } from 'vitest'

import '../react-fontawesome'

const root = fileURLToPath(new URL('../../../', import.meta.url))
const viewsRoot = path.join(root, 'views')
const nodeRequire = createRequire(import.meta.url)
const packEntries = {
  fas: nodeRequire.resolve('@fortawesome/free-solid-svg-icons'),
  far: nodeRequire.resolve('@fortawesome/free-regular-svg-icons'),
  fab: nodeRequire.resolve('@fortawesome/free-brands-svg-icons'),
}

const packLoaded = (prefix: keyof typeof packEntries): boolean =>
  Object.prototype.hasOwnProperty.call(nodeRequire.cache, packEntries[prefix])

const isIconName = (name: string): boolean => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name)

const quoted = (source: string): string[] =>
  [...source.matchAll(/'([^']+)'/g)].map((match) => match[1]).filter(isIconName)

/**
 * Collect the literal FontAwesome icons from host source, including the static
 * choices stored in maps. New literal icons therefore fail this test when they
 * are not part of the eager subset, instead of silently pulling a full pack.
 */
const collectHostIcons = (): {
  legacy: Set<string>
  official: Map<string, string>
  statusLabelIcons: Set<string>
  pluginButtonIcons: Set<string>
} => {
  const legacy = new Set<string>()
  const official = new Map<string, string>()
  const statusLabelIcons = new Set<string>()
  const pluginButtonIcons = new Set<string>()
  const files = readdirSync(viewsRoot, { recursive: true })
    .map((file) => String(file))
    .filter(
      (file) =>
        /\.tsx?$/.test(file) &&
        !file.includes(`${path.sep}__tests__${path.sep}`) &&
        !file.endsWith('.stories.tsx'),
    )

  for (const relative of files) {
    const source = readFileSync(path.join(viewsRoot, relative), 'utf8')
    if (!/FontAwesome|<FA\b/.test(source)) continue

    for (const match of source.matchAll(
      /<(?:FontAwesome|FA)\b[^>]*?\bname=(?:"([^"]+)"|'([^']+)')/g,
    )) {
      const name = match[1] ?? match[2]
      if (isIconName(name)) legacy.add(name)
    }

    // Literal branches in `<FontAwesome name={condition ? 'a' : 'b'} />`.
    for (const match of source.matchAll(/<(?:FontAwesome|FA)\b[^>]*?\bname=\{([^}]*)\}/g)) {
      const expression = match[1].replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
      quoted(expression).forEach((name) => legacy.add(name))
    }

    // Plugin metadata defaults such as `fa/th-large` become a legacy name.
    for (const match of source.matchAll(/'fa\/([a-z0-9-]+)'/g)) legacy.add(match[1])

    // Static plugin-button icon choices such as updateStatusFAname.
    for (const line of source.split('\n')) {
      if (!line.includes('FAname')) continue
      quoted(line).forEach((name) => {
        legacy.add(name)
        pluginButtonIcons.add(name)
      })
    }

    // The status label ICONS map is a literal record, not a JSX prop.
    const statusLabelMap = source.match(/\bconst ICONS\b[^=]*=\s*\{([\s\S]*?)\n\}/)
    if (statusLabelMap) {
      for (const match of statusLabelMap[1].matchAll(/\[ShipLabelStatus\.[^\]]+\]:\s*'([^']+)'/g)) {
        legacy.add(match[1])
        statusLabelIcons.add(match[1])
      }
    }

    // Static icon maps such as settings' TABS and the About links.
    for (const match of source.matchAll(/\bicon:\s*'([^']+)'/g)) {
      if (isIconName(match[1])) legacy.add(match[1])
    }
    for (const match of source.matchAll(/\bicon:\s*\[\s*'([^']+)'\s*,\s*'([^']+)'\s*\]/g)) {
      if (isIconName(match[2])) official.set(`${match[1]}/${match[2]}`, match[2])
    }

    for (const match of source.matchAll(
      /<(?:FontAwesomeIcon|FA)\b[^>]*?\bicon=\{\s*\[\s*'([^']+)'\s*,\s*'([^']+)'\s*\]\s*\}/g,
    )) {
      if (isIconName(match[2])) official.set(`${match[1]}/${match[2]}`, match[2])
    }
  }

  // assets/data/plugin.json drives the plugin list rendered by Settings, so
  // its metadata icons are live host inputs even though they are not literals
  // in a component file.
  const pluginData: unknown = JSON.parse(
    readFileSync(path.join(root, 'assets', 'data', 'plugin.json'), 'utf8'),
  )
  if (typeof pluginData === 'object' && pluginData !== null) {
    for (const entry of Object.values(pluginData)) {
      if (typeof entry !== 'object' || entry === null || !('icon' in entry)) continue
      const icon = entry.icon
      if (typeof icon === 'string' && isIconName(icon)) legacy.add(icon)
      if (Array.isArray(icon)) {
        for (const item of icon) {
          if (typeof item === 'string' && isIconName(item)) legacy.add(item)
        }
      }
    }
  }

  return { legacy, official, statusLabelIcons, pluginButtonIcons }
}

describe('core FontAwesome icons', () => {
  it('resolves and renders every static icon poi uses without loading a complete pack', () => {
    const { legacy, official, statusLabelIcons, pluginButtonIcons } = collectHostIcons()
    expect(legacy.size).toBeGreaterThan(20)
    expect(official.size).toBeGreaterThan(5)
    expect(statusLabelIcons.size).toBeGreaterThan(0)
    expect(pluginButtonIcons.size).toBeGreaterThan(0)

    for (const name of legacy) {
      const [prefix, iconName] = shim(name)
      expect(
        findIconDefinition({ prefix, iconName }),
        `${name} (${prefix}/${iconName}) from views/`,
      ).toBeDefined()
      expect(
        renderToStaticMarkup(React.createElement(FontAwesomeIcon, { icon: [prefix, iconName] })),
        name,
      ).toContain('<svg')
    }

    for (const [key, iconName] of official) {
      const [prefix] = key.split('/')
      const lookup = parse.icon([prefix, iconName])
      expect(findIconDefinition(lookup), key).toBeDefined()
      expect(
        renderToStaticMarkup(React.createElement(FontAwesomeIcon, { icon: lookup })),
        key,
      ).toContain('<svg')
    }

    expect(packLoaded('fas')).toBe(false)
    expect(packLoaded('far')).toBe(false)
    expect(packLoaded('fab')).toBe(false)
  })

  it('loads a cold icon and alias lazily while preserving a plugin override', () => {
    const definitions: Record<string, unknown> = Reflect.get(library, 'definitions')
    for (const prefix of ['fas', 'far', 'fab']) {
      const map = definitions[prefix]
      if (typeof map !== 'object' || map === null) throw new Error(`missing ${prefix} definitions`)
      expect(Object.values(map).every((value) => Array.isArray(value))).toBe(true)
    }
    const fas = definitions['fas']
    if (typeof fas !== 'object' || fas === null) throw new Error('missing fas definitions')
    expect(Reflect.has(fas, 'dragon')).toBe(false)
    expect(Object.keys(fas)).not.toContain('dragon')
    expect(packLoaded('fas')).toBe(false)

    const pluginCoffee = {
      prefix: 'fas',
      iconName: 'coffee',
      icon: [640, 512, [], 'f0f4', 'M0 0h640v512H0z'],
    } as const satisfies IconDefinition

    library.add(pluginCoffee)
    expect(packLoaded('fas')).toBe(false)

    const dragon = findIconDefinition({ prefix: 'fas', iconName: 'dragon' })
    expect(dragon).toBeDefined()
    expect(packLoaded('fas')).toBe(true)
    const loadedFas = Reflect.get(Reflect.get(library, 'definitions'), 'fas')
    expect(Reflect.has(loadedFas, 'dragon')).toBe(true)
    expect(Object.keys(loadedFas)).toContain('dragon')

    // v5/v6 alias lookup goes through the upstream alias table after the pack loads.
    expect(findIconDefinition({ prefix: 'fas', iconName: 'times' })?.iconName).toBe('xmark')

    // The plugin's explicit definition must win over the pack's coffee alias,
    // while the pack's canonical name and other aliases remain reachable.
    expect(findIconDefinition({ prefix: 'fas', iconName: 'coffee' })?.icon).toBe(pluginCoffee.icon)
    const mugSaucer = findIconDefinition({ prefix: 'fas', iconName: 'mug-saucer' })
    expect(mugSaucer).toBeDefined()
    expect(mugSaucer?.icon).not.toBe(pluginCoffee.icon)

    expect(
      renderToStaticMarkup(React.createElement(FontAwesomeIcon, { icon: ['fas', 'dragon'] })),
    ).toContain('<svg')
  })
})

describe('legacy FontAwesome runtime', () => {
  it('renders the injected legacy component for host and cold icons', () => {
    const env = { ...process.env }
    delete env.ELECTRON_RUN_AS_NODE

    const output = execFileSync(
      process.execPath,
      [path.join(root, 'views', 'polyfills', '__tests__', 'fixtures', 'verify-fontawesome.cjs')],
      { cwd: root, env, encoding: 'utf8' },
    )

    expect(JSON.parse(output)).toEqual({
      hostRenders: true,
      packsBeforeCold: { fas: false, far: false, fab: false },
      coldIconFound: true,
      coldIconRenders: true,
      aliasResolved: true,
      pluginOverridePreserved: true,
      nonOverlappingNamePreserved: true,
      fasLoadedAfterCold: true,
      farLoadedAfterCold: false,
      fabLoadedAfterCold: false,
    })
  }, 30_000)
})

describe('eager fallback', () => {
  it('loads the full packs when proxy installation is refused', () => {
    const env = { ...process.env }
    delete env.ELECTRON_RUN_AS_NODE

    const output = execFileSync(
      process.execPath,
      [
        path.join(
          root,
          'views',
          'polyfills',
          '__tests__',
          'fixtures',
          'verify-fontawesome-fallback.cjs',
        ),
      ],
      { cwd: root, env, encoding: 'utf8' },
    )

    expect(JSON.parse(output)).toEqual({
      packsLoaded: { fas: true, far: true, fab: true },
      coldIconRenders: true,
    })
  }, 30_000)
})

describe('cold alias compatibility', () => {
  const fixture = path.join(
    root,
    'views',
    'polyfills',
    '__tests__',
    'fixtures',
    'verify-cold-alias.cjs',
  )
  const scenarios = [
    'find',
    'icon',
    'official',
    'legacy',
    'mask',
    'custom',
    'officialCustom',
  ] as const
  const expected: Record<(typeof scenarios)[number], unknown> = {
    find: { iconName: 'car' },
    icon: { dataIcon: 'car', path: expect.any(String) },
    official: { dataIcon: 'car', path: expect.any(String) },
    legacy: { dataIcon: 'car', path: expect.any(String) },
    mask: { dataIcon: 'car', path: expect.any(String), mask: true },
    custom: { dataIcon: 'custom-probe', path: 'M0 0h512v512H0z' },
    officialCustom: { dataIcon: 'custom-probe', path: 'M0 0h512v512H0z' },
  }

  const run = (mode: 'lazy' | 'eager', scenario: (typeof scenarios)[number]): unknown => {
    const env: NodeJS.ProcessEnv = { ...process.env, MODE: mode, SCENARIO: scenario }
    delete env.ELECTRON_RUN_AS_NODE
    return JSON.parse(
      execFileSync(process.execPath, [fixture], {
        cwd: root,
        env,
        encoding: 'utf8',
      }),
    )
  }

  it('matches the eager library for every cold alias entry point', () => {
    for (const scenario of scenarios) {
      const lazy = run('lazy', scenario)
      expect(lazy, `${scenario} lazy`).toEqual(expected[scenario])
      expect(lazy, `${scenario} vs eager`).toEqual(run('eager', scenario))
    }
  }, 60_000)
})
