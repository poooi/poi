import type { Alignment } from '@blueprintjs/core'
import type { ConfigPath } from 'views/env'

import { Switch } from '@blueprintjs/core'
import React from 'react'
import { styled } from 'styled-components'

import { useConfig } from './use-config'

const SwitchWithMargin = styled(Switch)`
  margin-right: 8px;
`

interface Props {
  configName: string
  defaultValue?: boolean
  label: React.ReactNode
  disabled?: boolean
  alignIndicator?: Alignment
  className?: string
}

export const SwitchConfig = ({
  configName,
  defaultValue = false,
  label,
  disabled,
  alignIndicator,
  className,
}: Props) => {
  const value = useConfig(configName, defaultValue)

  const handleChange = () => {
    // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
    config.set(configName as ConfigPath, !value as never)
  }

  return (
    <SwitchWithMargin
      checked={value}
      onChange={handleChange}
      disabled={disabled}
      alignIndicator={alignIndicator}
      className={className}
    >
      {label}
    </SwitchWithMargin>
  )
}
