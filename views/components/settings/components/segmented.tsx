import type { ConfigPath } from 'views/env'

import { SegmentedControl } from '@blueprintjs/core'
import React from 'react'

import { useConfig } from './use-config'

interface SegmentedOption {
  value: string
  label: string
}

interface Props {
  configName: string
  defaultValue: string
  options: SegmentedOption[]
}

/** A string setting with a few short choices, picked from one compact control. */
export const SegmentedConfig = ({ configName, defaultValue, options }: Props) => {
  const value = useConfig(configName, defaultValue)

  const handleChange = (next: string) => {
    // same boundary as SwitchConfig: config paths are typed, the row passes a plain string
    // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
    config.set(configName as ConfigPath, next as never)
  }

  return (
    <SegmentedControl size="small" options={options} value={value} onValueChange={handleChange} />
  )
}
