import * as ts from 'typescript/ast'
import { API } from 'typescript/sync'

import { isStyledComponent } from './isStyledComponent.mjs'

/**
 * @typedef {object} NodeData
 * @property {string} css
 * @property {number} rangeStart
 * @property {number} rangeEnd
 * @property {Array<{ start: number, end: number }>} interpolationRanges
 * @property {{ line: number, column: number }} locationStart
 */

/** @type {API | undefined} */
let api

/**
 * Find the CSS templates in a JavaScript or TypeScript file.
 *
 * Errors are deliberately not caught: returning no templates would make stylelint pass without
 * checking anything. TypeScript recovers from syntax errors in the file itself without throwing.
 *
 * @param {string} inputCode
 * @param {import('postcss').ProcessOptions} [opts]
 * @returns {NodeData[]}
 */
export function parseJs(inputCode, opts) {
  /** @type {NodeData[]} */
  const foundNodes = []

  if (!inputCode.includes('`')) {
    return foundNodes
  }

  api ??= new API()
  const lease = api.createSourceFile(opts?.from || 'unnamed.tsx', inputCode)

  try {
    const { sourceFile } = lease

    /** @param {ts.Node} node */
    const visit = (node) => {
      if (isStyledComponent(node)) {
        const template = ts.isTaggedTemplateExpression(node)
          ? node.template
          : node.arguments[0].body
        foundNodes.push(getNodeCssData(template, inputCode, sourceFile))
      }
      // Block body: a truthy return value would stop the traversal
      node.forEachChild((child) => {
        visit(child)
      })
    }

    visit(sourceFile)
  } finally {
    lease.dispose()
  }

  return foundNodes
}

/**
 * @param {ts.TemplateExpression | ts.NoSubstitutionTemplateLiteral} template
 * @param {string} inputCode
 * @param {ts.SourceFile} sourceFile
 * @returns {NodeData}
 */
function getNodeCssData(template, inputCode, sourceFile) {
  // `pos` includes leading whitespace and comments, `getStart()` is the backtick itself
  const templateStart = template.getStart(sourceFile)
  const rangeStart = templateStart + 1
  const rangeEnd = template.end - 1

  const interpolationRanges = ts.isTemplateExpression(template)
    ? Array.from(template.templateSpans, (span) => ({
        // Include `${`
        start: span.pos - 2,
        // Include `}`, which the literal after the expression starts with
        end: span.literal.getStart(sourceFile) + 1,
      }))
    : []

  const { line, character } = sourceFile.getLineAndCharacterOfPosition(templateStart)

  return {
    css: inputCode.slice(rangeStart, rangeEnd),
    interpolationRanges,
    rangeStart,
    rangeEnd,
    // Position of rangeStart, counted from 1
    locationStart: { line: line + 1, column: character + 2 },
  }
}
