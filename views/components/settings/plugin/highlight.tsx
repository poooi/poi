import React from 'react'
import { styled } from 'styled-components'

import { splitByQuery } from './plugin-filter'

const Mark = styled.mark`
  padding: 0 1px;
  border-radius: 2px;
  background: rgb(251 208 101 / 0.35);
  color: inherit;
`

/** Text with every occurrence of the filter query marked. */
export const Highlight = ({ text, query }: { text: string; query: string }) => (
  <>
    {splitByQuery(text, query).map((part, index) =>
      part.match ? <Mark key={index}>{part.text}</Mark> : part.text,
    )}
  </>
)
