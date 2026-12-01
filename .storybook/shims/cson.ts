/**
 * CSON is a Node-only format. Rendering a story does not need quest-goal or
 * tracking files, so the browser shim degrades to empty data.
 */
const parseCSONFile = (): Record<string, never> => ({})
const stringify = (value: unknown): string => JSON.stringify(value)

const cson = {
  parseCSONFile,
  stringify,
}

export { parseCSONFile, stringify }
export default cson
