import type { ReactNode, FC } from 'react'

import React from 'react'

interface CustomTagProps {
  tag?: keyof React.JSX.IntrinsicElements
  children?: ReactNode
  className?: string
}

export const CustomTag: FC<CustomTagProps> = ({ tag = 'div', className, children, ...props }) => {
  // Custom elements are authored with a `class` attribute; standard HTML and
  // SVG elements use React's `className`. Passing `class` to a built-in element
  // is an invalid DOM property, while `className` works for both.
  const isCustomElement = tag.includes('-')
  return React.createElement<Record<string, unknown>>(
    tag,
    isCustomElement ? { ...props, class: className } : { ...props, className },
    children,
  )
}
