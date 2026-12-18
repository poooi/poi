import React, { useMemo } from 'react'
import { Remarkable } from 'remarkable'

interface MarkdownProps {
  source?: string
  options?: ConstructorParameters<typeof Remarkable>[0]
  container?: keyof React.JSX.IntrinsicElements
}

/**
 * Minimal Markdown renderer for trusted, bundled text.
 *
 * Replaces `react-remarkable`, whose class component still uses the removed
 * `componentWillUpdate` lifecycle. Output matches it: a container with a single
 * span holding the rendered HTML.
 */
export const Markdown = ({ source, options, container: Container = 'div' }: MarkdownProps) => {
  const html = useMemo(
    () => (source ? new Remarkable(options).render(source) : ''),
    [source, options],
  )

  return (
    <Container>{source ? <span dangerouslySetInnerHTML={{ __html: html }} /> : null}</Container>
  )
}
