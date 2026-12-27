import PostCSSStringifier from 'postcss/lib/stringifier'

export class Stringifier extends PostCSSStringifier {
  /**
   * @param {import("postcss").Builder} builder
   */
  constructor(builder) {
    super(builder)

    // Used to restore builder, which we replace for non-component roots to avoid adding these roots twice
    this.originalBuilder = builder

    // Non-component roots
    /** @type {Array<{ start: number; end: number; content: string; originalContent: string; }>} */
    this.stringifiedInterpolations = []
  }

  /**
   * @param {import("postcss").Document} node
   */
  document(node) {
    // If file has no components return it's original content
    if (node.nodes.length === 0) {
      // @ts-ignore -- it will have source, because parser always sets it
      this.builder(node.source.input.css)

      return
    }

    const interpolationRoots = node.nodes.filter((item) => !item.raws.styledSyntaxIsComponent)

    for (const child of interpolationRoots) {
      let content = ''

      this.builder = (/** @type {string} */ item) => {
        content += item
      }

      // @ts-ignore
      const semicolon = /** @type {import("postcss").Root["raws"]["semicolon"]} */ (
        this.raw(child, 'semicolon')
      )

      this.stringify(child, semicolon)

      const stringifiedInterpolation = {
        start: child.raws.styledSyntaxRangeStart,
        end: child.raws.styledSyntaxRangeEnd,
        content,
        originalContent: child.raws.styledOriginalContent,
      }

      this.stringifiedInterpolations.push(stringifiedInterpolation)
    }

    this.builder = this.originalBuilder

    this.body(node)
  }

  /**
   * @param {import("postcss").Root} node
   */
  root(node) {
    if (node.raws.codeBefore) {
      this.builder(node.raws.codeBefore)
    }

    // `Input` takes a leading U+FEFF off a template's content, and PostCSS's `root()` prints it back the same way
    if (node.source?.input.hasBOM) {
      this.builder('\uFEFF', node, 'start')
    }

    this.body(node)

    if (node.raws.after) {
      node.raws.after = this.replaceInterpolations(node.raws.after, node.raws.styledSyntaxRangeEnd)

      this.builder(node.raws.after)
    }

    if (node.raws.codeAfter) {
      this.builder(node.raws.codeAfter)
    }
  }

  /**
   * @param {import("postcss").Container<import("postcss").ChildNode> | import("postcss").Document} node
   */
  body(node) {
    // STYLED PATCH {
    let nodes = node.nodes

    // Ignore interpolations for a Document node
    if (isDocument(node)) {
      nodes = node.nodes.filter((item) => item.raws.styledSyntaxIsComponent)
    }

    if (!nodes) {
      return
    }
    // } STYLED PATCH

    let last = nodes.length - 1

    while (last > 0) {
      if (nodes[last].type !== 'comment') break

      last -= 1
    }

    // @ts-ignore -- PostCSS code
    const semicolon = this.raw(node, 'semicolon')

    for (let i = 0; i < nodes.length; i++) {
      const child = nodes[i]

      let before = this.raw(child, 'before')

      if (before) {
        // STYLED PATCH {
        if (child?.source?.start?.offset !== undefined) {
          // @ts-ignore -- TODO
          before = this.replaceInterpolations(before, child.source.start.offset)
        }
        // } STYLED PATCH

        // @ts-ignore -- PostCSS code
        this.builder(before)
      }

      // @ts-ignore -- PostCSS code
      this.stringify(child, last !== i || semicolon)
    }
  }

  /**
   * @param {import("postcss").Rule | import("postcss").AtRule} node
   * @param {string} start
   */
  block(node, start) {
    const between = this.raw(node, 'between', 'beforeOpen')

    this.builder(start + between + '{', node, 'start')

    let after

    if (node.nodes && node.nodes.length) {
      this.body(node)
      after = this.raw(node, 'after')
    } else {
      after = this.raw(node, 'after', 'emptyBody')
    }

    if (after) {
      // STYLED PATCH {
      if (node?.source?.end?.offset !== undefined) {
        // @ts-ignore -- TODO
        after = this.replaceInterpolations(after, node.source.end.offset)
      }
      // } STYLED PATCH

      // @ts-ignore -- PostCSS code
      this.builder(after)
    }

    this.builder('}', node, 'end')
  }

  /**
   * @param {string} str
   * @param {number} strEndOffset
   *
   * @returns {string}
   */
  replaceInterpolations(str, strEndOffset) {
    let newStr = str

    if (newStr.includes('${')) {
      const startOfStr = strEndOffset - newStr.length
      const endOfStr = strEndOffset

      for (let i = 0; i < this.stringifiedInterpolations.length; i++) {
        const interpolation = this.stringifiedInterpolations[i]

        if (startOfStr <= interpolation.start && interpolation.end <= endOfStr) {
          newStr = newStr.replace(interpolation.originalContent, interpolation.content)
        }
      }
    }

    return newStr
  }
}

/**
 * @param {import("postcss").Container<import("postcss").ChildNode> | import("postcss").Document} node
 *
 * @returns {node is import("postcss").Document}
 */
function isDocument(node) {
  return node.type === 'document'
}
