/**
 * Browser replacement for the `glob` package. Storybook has no local plugin or
 * data directories to scan, so every pattern resolves to an empty list.
 */
export const globSync = (): string[] => []
export const glob = async (): Promise<string[]> => []
export const sync = (): string[] => []

export default glob
