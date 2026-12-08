import { get } from 'lodash'
import { useSelector } from 'react-redux'

type ConfigState = { config: Record<string, unknown> }

/**
 * Reads one primitive config value, falling back to `defaultValue` when the stored value is
 * missing or of a different type (e.g. a hand-edited config.cson).
 */
export function useConfig(path: string, defaultValue: boolean): boolean
export function useConfig(path: string, defaultValue: number): number
export function useConfig(path: string, defaultValue: string): string
export function useConfig(
  path: string,
  defaultValue: boolean | number | string,
): boolean | number | string {
  const stored: unknown = useSelector((state: ConfigState) => get(state.config, path))
  switch (typeof defaultValue) {
    case 'boolean':
      return typeof stored === 'boolean' ? stored : defaultValue
    case 'number':
      return typeof stored === 'number' && Number.isFinite(stored) ? stored : defaultValue
    default:
      return typeof stored === 'string' ? stored : defaultValue
  }
}
