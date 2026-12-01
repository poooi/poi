import { vi } from 'vitest'

export const parseCSONFile = vi.fn(() => ({}))
export const stringify = vi.fn(() => 'CSON Stringified')

const CSON = {
  parseCSONFile,
  stringify,
}

export default CSON
