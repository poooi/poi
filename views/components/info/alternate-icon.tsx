import { Icon, type IconName } from '@blueprintjs/core'
import React from 'react'
import { styled } from 'styled-components'

const ContextIcon = styled.span`
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;

  .context-icon-badge {
    position: absolute;
    right: -5px;
    bottom: -5px;
    display: flex;
    padding: 1px;
    border-radius: 50%;
    background-color: var(--bp-intent-primary-rest);
    color: var(--bp-intent-primary-foreground);
  }
`

/**
 * The alternate action of a toolbar button is bound to right click, which is
 * undiscoverable and unreachable on a touchpad-only setup. Reuse the base icon
 * so the popped-up button still reads as "the same button", and badge it with
 * the icon of what the alternate action actually does.
 */
export const AlternateIcon = ({ icon, badge }: { icon: IconName; badge: IconName }) => (
  <ContextIcon>
    <Icon icon={icon} />
    <Icon className="context-icon-badge" icon={badge} size={10} />
  </ContextIcon>
)
