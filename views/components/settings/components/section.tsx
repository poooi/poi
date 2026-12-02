/**
 * section is a group of settings on certain subject
 */
import type { ReactNode } from 'react'

import { Card, H3 } from '@blueprintjs/core'
import React, { forwardRef } from 'react'
import { styled } from 'styled-components'

interface SectionProps {
  title?: ReactNode
  children: ReactNode
  className?: string
}

const SectionCard = styled(Card)`
  & + & {
    margin-top: 0.625em;
  }
`

export const Section = forwardRef<HTMLDivElement, SectionProps>(
  ({ title, children, ...props }, ref) => (
    <SectionCard {...props} ref={ref}>
      {title && <H3>{title}</H3>}
      {children}
    </SectionCard>
  ),
)
Section.displayName = 'Section'

export const Wrapper = styled.div`
  display: flex;
  flex-wrap: wrap;
  width: 100%;
  align-items: center;

  .bp3-switch {
    margin-right: 2em;
  }

  .bp3-form-content {
    flex: 1;
  }

  .bp3-numeric-input {
    display: inline-flex;
  }

  .bp3-numeric-input .bp3-input-group {
    width: 5em;
  }

  .bp3-callout {
    font-size: 12px;
  }
`

export const FillAvailable = styled(Wrapper)`
  > .bp3-form-group {
    width: 100%;
  }
`

export const HalfWrapper = styled(Wrapper)`
  width: 50%;
`
