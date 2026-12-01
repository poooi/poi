/**
 * Theme loading in the real renderer manipulates Electron windows and injects
 * `<link>` elements. Storybook manages both through the toolbar instead.
 */
export const loadStyle = (): void => undefined

export default { loadStyle }
