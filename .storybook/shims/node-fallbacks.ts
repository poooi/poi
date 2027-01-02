/**
 * Last-resort stubs for Node-oriented packages that can be pulled in by a
 * component tree. None of these have a meaningful browser implementation.
 */
const noop = (): undefined => undefined

export const init = noop
export const configureScope = (callback: (scope: Record<string, unknown>) => void): void => {
  callback({ setExtra: noop, setTag: noop, setContext: noop })
}
export const withScope = (callback: (scope: Record<string, unknown>) => void): void => {
  callback({ setExtra: noop, setTag: noop, setContext: noop })
}
export const setTag = noop
export const setContext = noop
export const addBreadcrumb = noop

export const captureException = (): string => 'storybook-event'
export const captureMessage = (): string => 'storybook-event'

export const osName = (): string => 'Storybook'
export const getOsName = (): string => 'Storybook'
export const createTitlebar = (): Record<string, never> => ({})
export const titlebar = { create: createTitlebar }
export const WindowBounds = class {
  getBounds = () => ({ x: 0, y: 0, width: 1200, height: 800 })
}

export { noop }
export default osName
