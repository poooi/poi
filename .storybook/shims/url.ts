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

export default { fileURLToPath, pathToFileURL }
