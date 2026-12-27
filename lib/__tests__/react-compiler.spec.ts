import { transformSync } from '@babel/core'
import { globSync, readFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const configFile = path.join(repoRoot, 'babel.config.js')

const compile = (code: string, filename: string): string =>
  transformSync(code, { babelrc: false, configFile, filename })?.code ?? ''

const count = (code: string, pattern: RegExp): number => code.match(pattern)?.length ?? 0

const DIRECTIVE = /^\s*'use memo'$/gm
const MEMO_CACHE = /_reactCompilerRuntime\.c\)\(\d+\)/g

const component = `
import React from 'react'
export const Optimized = ({ name }: { name: string }) => {
  'use memo'
  return <b title={name}>{name}</b>
}
export const Untouched = ({ name }: { name: string }) => <i title={name}>{name}</i>
`

describe('React Compiler pilot', () => {
  const pilots = globSync('views/**/*.{ts,tsx}', { cwd: repoRoot }).filter(
    (file) => count(readFileSync(path.join(repoRoot, file), 'utf8'), DIRECTIVE) > 0,
  )

  it('has opted-in components', () => {
    expect(pilots.length).toBeGreaterThan(0)
  })

  // The compiler skips what it cannot handle without an error, so an opted-in
  // component could silently stay unoptimized.
  it.each(pilots)('compiles every opted-in function in %s', (file) => {
    const filename = path.join(repoRoot, file)
    const source = readFileSync(filename, 'utf8')
    expect(count(compile(source, filename), MEMO_CACHE)).toBe(count(source, DIRECTIVE))
  })

  it.each(['views/example.tsx', 'app_compiled/stage1/views/example.tsx'])(
    'compiles only opted-in functions in %s',
    (file) => {
      expect(count(compile(component, path.join(repoRoot, file)), MEMO_CACHE)).toBe(1)
    },
  )

  it.each([
    path.join(os.tmpdir(), 'poi-plugin-example', 'views', 'example.tsx'),
    path.join(repoRoot, 'plugins', 'node_modules', 'poi-plugin-example', 'views', 'example.tsx'),
  ])('leaves plugin code alone: %s', (filename) => {
    expect(compile(component, filename)).not.toContain('react-compiler-runtime')
  })
})
