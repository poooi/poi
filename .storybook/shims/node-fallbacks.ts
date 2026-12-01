/**
 * Last-resort stubs for Node-oriented packages that can be pulled in by a
 * component tree. None of these have a meaningful browser implementation.
 */
const noop = (): undefined => undefined

export const osName = async (): Promise<string> => 'Storybook'
export const getOsName = (): string => 'Storybook'
export const createTitlebar = (): Record<string, never> => ({})
export const titlebar = { create: createTitlebar }
export const WindowBounds = class {
  getBounds = () => ({ x: 0, y: 0, width: 1200, height: 800 })
}

export { noop }
export default osName
