/**
 * Browser replacement for the small part of Node's `assert` used by the
 * renderer. The custom-certificate-authority settings imports the default
 * export and calls it directly; Vite otherwise leaves the Node built-in empty.
 */
type Assert = (value: unknown, message?: string | Error) => asserts value

const assert: Assert = (value, message) => {
  if (value) return
  throw message instanceof Error ? message : new Error(message ?? 'Assertion failed')
}

export const strict = assert
export const ok = assert
export default assert
