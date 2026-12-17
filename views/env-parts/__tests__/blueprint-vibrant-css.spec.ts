import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

// assets/css/blueprint-vibrant.css is a hand-written override layered over the stock
// @blueprintjs/core stylesheet. If a Blueprint upgrade renames a class prefix (bp6- → bp7-)
// or a design token, the override stops matching without any error, so check it here.

const require = createRequire(import.meta.url)

const read = (path: string) => readFileSync(path, 'utf8')
const stripComments = (source: string) => source.replace(/\/\*[\s\S]*?\*\//g, '')
const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const blueprintCss = read(require.resolve('@blueprintjs/core/lib/css/blueprint.css'))
const vibrantCss = stripComments(
  read(fileURLToPath(new URL('../../../assets/css/blueprint-vibrant.css', import.meta.url))),
)
// theme.ts hard-codes the class names it puts on <body>
const themeSource = read(fileURLToPath(new URL('../theme.ts', import.meta.url)))

const unique = (matches: Iterable<string>) => [...new Set(matches)].sort()

const blueprintClassesIn = (source: string) => unique(source.match(/\bbp\d+-[\w-]+/g) ?? [])

// A name ending in "-" is a prefix from an attribute selector such as [class*="bp6-intent-"]
const isBlueprintClass = (name: string) =>
  name.endsWith('-')
    ? blueprintCss.includes(`.${name}`)
    : new RegExp(`\\.${escapeRegExp(name)}(?![\\w-])`).test(blueprintCss)

describe('blueprint-vibrant.css compatibility with installed @blueprintjs/core', () => {
  const vibrantClasses = blueprintClassesIn(vibrantCss)
  const themeClasses = blueprintClassesIn(themeSource)
  const tokens = unique(vibrantCss.match(/--bp-[\w-]+/g) ?? [])

  it('finds the Blueprint names it is meant to check', () => {
    expect(vibrantClasses.length).toBeGreaterThan(0)
    expect(themeClasses.length).toBeGreaterThan(0)
    expect(tokens.length).toBeGreaterThan(0)
  })

  it('only targets classes that exist in blueprint.css', () => {
    expect(vibrantClasses.filter((name) => !isBlueprintClass(name))).toEqual([])
  })

  it('only sets classes on <body> in theme.ts that exist in blueprint.css', () => {
    expect(themeClasses.filter((name) => !isBlueprintClass(name))).toEqual([])
  })

  it('only overrides design tokens that blueprint.css defines', () => {
    expect(tokens.filter((token) => !blueprintCss.includes(`${token}:`))).toEqual([])
  })
})
