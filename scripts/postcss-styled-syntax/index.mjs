// PostCSS syntax for styled-components templates, used by stylelint for `.tsx` files.
//
// Copied from postcss-styled-syntax 0.7.4 (MIT, see LICENSE.md), which depends on TypeScript 6.
// Differences in behaviour:
// - `parseJs.mjs` and `isStyledComponent.mjs` use the TypeScript 7 API
// - `parser.mjs` reports the right column for syntax errors on the first line of a template
// - `tokenizer.mjs` keeps a `$` that doesn't start an interpolation
// Delete this folder once upstream supports TypeScript 7:
// https://github.com/hudochenkov/postcss-styled-syntax
import { parse } from './parse.mjs'
import { Stringifier } from './stringifier.mjs'

/** @type {import('postcss').Stringifier} */
const stringify = (node, builder) => {
  new Stringifier(builder).stringify(node)
}

export default { parse, stringify }
