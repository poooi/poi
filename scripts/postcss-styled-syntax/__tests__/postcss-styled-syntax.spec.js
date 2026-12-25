import stylelint from 'stylelint'
import { describe, expect, it } from 'vitest'

import syntax from '../index.mjs'
import { parseJs } from '../parseJs.mjs'

const find = (code) => parseJs(code, { from: 'example.tsx' })

describe('parseJs', () => {
  it.each([
    ['styled.div', 'styled.div`color: red;`'],
    ['styled.div with a type argument', 'styled.div<{ $a: boolean }>`color: red;`'],
    ['styled(Component)', 'styled(Button)`color: red;`'],
    ['styled.div.attrs()', 'styled.div.attrs({ a: 1 })`color: red;`'],
    ['styled(Component).attrs()', 'styled(Button).attrs({ a: 1 })`color: red;`'],
    ['css', 'css`color: red;`'],
    ['createGlobalStyle', 'createGlobalStyle`color: red;`'],
    ['styled.div(props => template)', 'styled.div((p) => `color: red;`)'],
    ['styled(Component)(props => template)', 'styled(Button)((p) => `color: red;`)'],
    ['a comment before the template', 'styled.div/* ` */ `color: red;`'],
    ['CRLF, CJK and emoji before it', '"提督😀"\r\nconst b = styled.div`color: red;`'],
  ])('finds %s', (_, expression) => {
    const code = `const a = ${expression}`
    const nodes = find(code)

    expect(nodes.map((node) => node.css)).toEqual(['color: red;'])

    // The range and the line/column name the same character
    const [{ rangeStart, rangeEnd, locationStart }] = nodes
    expect(code.slice(rangeStart, rangeEnd)).toBe('color: red;')
    const linesBefore = code.slice(0, rangeStart).split('\n')
    expect(locationStart).toEqual({
      line: linesBefore.length,
      column: linesBefore[linesBefore.length - 1].length + 1,
    })
  })

  it('ignores other templates and styled calls without arguments', () => {
    expect(find('const a = `color: red;`; const b = html`<p>`; styled.div(); styled(A)()')).toEqual(
      [],
    )
  })

  it('covers each interpolation from ${ to }', () => {
    const code =
      'const a = styled.div`\n  color: ${/* } */ b};\r\n  width: ${(p) => `${p.w}px`};\n`'
    const [node] = find(code)

    expect(node.interpolationRanges.map(({ start, end }) => code.slice(start, end))).toEqual([
      '${/* } */ b}',
      '${(p) => `${p.w}px`}',
    ])
  })

  it('finds css nested in an interpolation', () => {
    const nodes = find('const a = styled.div`${(p) => p.a && css`color: red;`}`')

    expect(nodes.map((node) => node.css)).toEqual([
      '${(p) => p.a && css`color: red;`}',
      'color: red;',
    ])
  })
})

describe('syntax', () => {
  it('prints an unchanged file back exactly', () => {
    const code =
      'const a = styled.div`\r\n  color: ${b};\n  ${(p) => p.a && css`\n    top: 0;\n  `}\n`\nconst c = 1\n'
    let output = ''
    syntax.stringify(syntax.parse(code, { from: 'example.tsx' }), (part) => {
      output += part
    })

    expect(output).toBe(code)
  })

  it.each([
    ['first line of the template', 'const a = 1\nconst b = styled.div`} color: red;`'],
    ['later line of the template', 'const a = 1\nconst b = styled.div`\n  color: red;\n  }`'],
    ['first line of the file', 'const b = styled.div`} color: red;`'],
  ])('reports the file position of a CSS syntax error on the %s', (_, code) => {
    const linesBefore = code.slice(0, code.indexOf('}')).split('\n')
    const line = linesBefore.length
    const column = linesBefore[line - 1].length + 1

    expect(() => syntax.parse(code, { from: 'example.tsx' })).toThrow(
      expect.objectContaining({
        line,
        column,
        message: expect.stringContaining(`:${line}:${column}: Unexpected }`),
      }),
    )
  })

  it.each(['width: $x;', '$x: 1px;', 'width: $${x};', 'width: calc($x + ${y});'])(
    'keeps a $ outside an interpolation: %s',
    (css) => {
      const code = `const a = styled.div\`${css}\``
      let output = ''
      syntax.stringify(syntax.parse(code, { from: 'example.tsx' }), (part) => {
        output += part
      })

      expect(output).toBe(code)
    },
  )

  // Guards against the syntax finding no CSS, which stylelint reports as success
  it('lets stylelint report and fix errors in a .tsx file', async () => {
    const code = 'const a = styled.div`\n  color: ${b};\n  colr: red;\n  color: #FFFFFF;\n`\n'
    const config = {
      customSyntax: syntax,
      rules: { 'property-no-unknown': true, 'color-hex-length': 'short' },
    }

    const { results } = await stylelint.lint({ code, codeFilename: 'example.tsx', config })
    expect(results[0].warnings.map(({ line, column, rule }) => [line, column, rule])).toEqual([
      [4, 10, 'color-hex-length'],
      [3, 3, 'property-no-unknown'],
    ])

    const fixed = await stylelint.lint({ code, codeFilename: 'example.tsx', config, fix: true })
    expect(fixed.code).toBe(code.replace('#FFFFFF', '#FFF'))
  })
})
