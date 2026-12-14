import type { RootState } from 'views/redux/reducer-factory'

import { useMemo } from 'react'
import { useSelector } from 'react-redux'
import { config } from 'views/env'

import {
  type ControlLayout,
  DEFAULT_CONTROL_LAYOUT,
  normalizeControlLayout,
} from './control-layout'

/** The control bar layout from config, validated and completed. */
export const useControlLayout = (): ControlLayout => {
  const stored: unknown = useSelector((state: RootState) => state.config?.poi?.control)
  return useMemo(() => normalizeControlLayout(stored), [stored])
}

export const saveControlLayout = ({ order, hidden, alternate }: ControlLayout) => {
  config.set('poi.control', { order: [...order], hidden: [...hidden], alternate: { ...alternate } })
}

export const resetControlLayout = () => saveControlLayout(DEFAULT_CONTROL_LAYOUT)
