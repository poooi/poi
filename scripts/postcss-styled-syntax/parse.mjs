import postcss from 'postcss'

import { parseJs } from './parseJs.mjs'
import { Parser } from './parser.mjs'

/** @typedef {import('./parseJs.mjs').NodeData} NodeData */

/** @type {import('postcss').Parser<import('postcss').Document>} */
export function parse(css, opts) {
  const inputCode = typeof css === 'string' ? css : css.toString()

  const options = opts ?? {}

  options.document = inputCode

  const document = new postcss.Document({
    source: {
      input: new postcss.Input(inputCode, options),
      start: { offset: 0, line: 1, column: 1 },
    },
  })

  /** @type {NodeData[]} */
  const foundNodes = parseJs(inputCode, opts)

  const components = foundNodes.filter((node) => isComponent(node, foundNodes))
  const lastComponent = components[components.length - 1]

  let previousComponentRangeEnd = 0

  for (const node of foundNodes) {
    const input = new postcss.Input(node.css, options)

    // `Input` takes a leading U+FEFF off `input.css`, which the tokenizer reads
    const bomLength = input.hasBOM ? 1 : 0

    const interpolationsRanges = node.interpolationRanges.map((range) => {
      return {
        start: range.start - node.rangeStart - bomLength,
        end: range.end - node.rangeStart - bomLength - 1,
      }
    })

    const parser = new Parser(input, {
      interpolations: interpolationsRanges,
      isComponent: isComponent(node, foundNodes),
      raws: {
        originalContent: node.css,
        rangeStart: node.rangeStart,
        rangeEnd: node.rangeEnd,
        locationStart: node.locationStart,
      },
    })

    parser.parse()

    // @ts-ignore -- Parser types are missing in PostCSS
    const parsedNode = parser.root

    if (isComponent(node, foundNodes)) {
      parsedNode.raws.codeBefore = inputCode.slice(previousComponentRangeEnd, node.rangeStart)

      previousComponentRangeEnd = node.rangeEnd

      const isLastNode = node.rangeStart === lastComponent?.rangeStart

      if (isLastNode) {
        parsedNode.raws.codeAfter = inputCode.slice(node.rangeEnd)
      }
    }

    document.append(parsedNode)
  }

  return document
}

/**
 * Check if it's a standalone component or interpolation within a component
 *
 * @param {NodeData} node
 * @param {NodeData[]} allNodes
 * @returns {boolean}
 */
function isComponent(node, allNodes) {
  const isSubNode = allNodes.some((item) => {
    return item.interpolationRanges.some((range) => {
      return range.start < node.rangeStart && node.rangeEnd < range.end
    })
  })

  return !isSubNode
}
