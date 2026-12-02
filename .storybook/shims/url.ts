const BrowserURL = globalThis.URL
export { BrowserURL as URL }

const normalizeAssetPath = (filePath: string): string => {
  const normalized = filePath.replace(/\\/g, '/')
  const assetIndex = normalized.indexOf('assets/')
  if (assetIndex !== -1) return normalized.slice(assetIndex)
  return normalized.replace(/^\.\//, '').replace(/^\/+/, '')
}

/**
 * The real helper returns a `file://` URL. Browsers block those, so resolve
 * against the Storybook document instead. This also works under a sub-path.
 */
export function pathToFileURL(filePath: string): URL {
  return new URL(`./${normalizeAssetPath(filePath)}`, document.baseURI)
}

export function fileURLToPath(value: string | URL): string {
  return normalizeAssetPath(String(value))
}

/**
 * Minimal replacement for `url.format`, which `views/utils/tools.ts` uses to
 * build `file://` URLs. Browsers cannot load those, so return a relative asset
 * path instead.
 */
export function format(value: unknown): string {
  if (typeof value === 'string') return normalizeAssetPath(value)
  if (value && typeof value === 'object' && 'pathname' in value) {
    const pathname = value.pathname
    if (typeof pathname === 'string') return `./${normalizeAssetPath(pathname)}`
  }
  return ''
}

export default { fileURLToPath, format, pathToFileURL }
