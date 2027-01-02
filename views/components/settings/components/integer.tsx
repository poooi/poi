import type { ConfigPath } from 'views/env'

import { NumericInput } from '@blueprintjs/core'
import { debounce, get } from 'lodash'
import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { useSelector } from 'react-redux'

type ConfigState = { config: Record<string, unknown> }

type Props = {
  configName: string
  defaultValue?: number
  onDraftChange?: (valueAsNumber: number | undefined, valueAsString: string | undefined) => void
} & Omit<React.ComponentPropsWithoutRef<typeof NumericInput>, 'value' | 'onValueChange'>

const toInteger = (value: unknown): number | undefined => {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined
  return Math.round(value)
}

const clamp = (value: number, min?: number, max?: number): number => {
  let next = value
  if (min !== undefined && next < min) next = min
  if (max !== undefined && next > max) next = max
  return next
}

const isOutOfBounds = (value: number, min?: number, max?: number): boolean =>
  (min !== undefined && value < min) || (max !== undefined && value > max)

export const IntegerConfig = ({
  configName,
  defaultValue = 0,
  min,
  max,
  clampValueOnBlur,
  onBlur,
  onDraftChange,
  ...rest
}: Props) => {
  const storeValue = useSelector((state: ConfigState) =>
    get(state.config, configName, defaultValue),
  )
  // A bounded, finite value is the only thing the control may display when the
  // user is not editing: an invalid persisted value must not be fed back into
  // NumericInput as its controlled value.
  const fallback = clamp(toInteger(defaultValue) ?? 0, min, max)
  const committedValue = clamp(toInteger(storeValue) ?? fallback, min, max)

  const [draft, setDraft] = useState<string | undefined>(undefined)
  const [draftValue, setDraftValue] = useState<number | undefined>(undefined)

  const commit = useCallback(
    (next: number) => {
      // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
      config.set(configName as ConfigPath, Math.round(clamp(next, min, max)) as never)
    },
    [configName, min, max],
  )

  const debouncedCommit = useMemo(() => debounce(commit, 200), [commit])

  useEffect(
    () => () => {
      debouncedCommit.flush()
    },
    [debouncedCommit],
  )

  const handleValueChange = useCallback(
    (valueAsNumber: number, valueAsString: string) => {
      setDraft(valueAsString)

      if (!Number.isFinite(valueAsNumber)) {
        setDraftValue(undefined)
        onDraftChange?.(undefined, valueAsString)
        debouncedCommit.cancel()
        return
      }

      setDraftValue(valueAsNumber)
      onDraftChange?.(valueAsNumber, valueAsString)
      if (isOutOfBounds(valueAsNumber, min, max)) {
        // Keep the draft editable, but do not publish an out-of-range value.
        debouncedCommit.cancel()
        return
      }

      debouncedCommit(valueAsNumber)
    },
    [debouncedCommit, min, max, onDraftChange],
  )

  const handleBlur = useCallback(
    (event: React.FocusEvent<HTMLInputElement>) => {
      const hadDraft = draft !== undefined

      setDraft(undefined)
      setDraftValue(undefined)
      onDraftChange?.(undefined, undefined)
      debouncedCommit.cancel()

      if (hadDraft && draftValue !== undefined) {
        const next = clampValueOnBlur ? clamp(draftValue, min, max) : draftValue
        if (clampValueOnBlur || !isOutOfBounds(next, min, max)) {
          commit(next)
        }
      }

      onBlur?.(event)
    },
    [clampValueOnBlur, commit, debouncedCommit, draft, draftValue, min, max, onBlur, onDraftChange],
  )

  // While an out-of-range draft is being edited, omit the bounds so
  // NumericInput does not treat the draft as an invalid controlled value. The
  // handlers above still enforce the bounds when writing and on blur.
  const draftWithinBounds =
    draft === undefined || (draftValue !== undefined && !isOutOfBounds(draftValue, min, max))

  return (
    <NumericInput
      {...rest}
      clampValueOnBlur={false}
      max={draftWithinBounds ? max : undefined}
      min={draftWithinBounds ? min : undefined}
      onBlur={handleBlur}
      onValueChange={handleValueChange}
      value={draft ?? committedValue}
    />
  )
}
