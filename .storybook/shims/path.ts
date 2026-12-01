const normalize = (value: string): string => {
  const parts: string[] = []
  for (const part of value.replace(/\\/g, '/').split('/')) {
    if (!part || part === '.') continue
    if (part === '..') {
      parts.pop()
      continue
    }
    parts.push(part)
  }
  return parts.join('/')
}

export const sep = '/'
export const delimiter = ':'

export function join(...parts: string[]): string {
  return normalize(parts.filter(Boolean).join('/'))
}

export function resolve(...parts: string[]): string {
  return `/${join(...parts)}`
}

export function normalizePath(value: string): string {
  return normalize(value)
}

export function dirname(value: string): string {
  const normalized = normalize(value)
  const index = normalized.lastIndexOf('/')
  return index === -1 ? '.' : normalized.slice(0, index) || '/'
}

export function basename(value: string, suffix?: string): string {
  const normalized = normalize(value)
  const name = normalized.slice(normalized.lastIndexOf('/') + 1)
  return suffix && name.endsWith(suffix) ? name.slice(0, -suffix.length) : name
}

export function extname(value: string): string {
  const name = basename(value)
  const index = name.lastIndexOf('.')
  return index <= 0 ? '' : name.slice(index)
}

export function isAbsolute(value: string): boolean {
  return value.startsWith('/') || /^[a-zA-Z]:[\\/]/.test(value)
}

export function relative(from: string, to: string): string {
  const fromParts = normalize(from).split('/').filter(Boolean)
  const toParts = normalize(to).split('/').filter(Boolean)
  while (fromParts.length && toParts.length && fromParts[0] === toParts[0]) {
    fromParts.shift()
    toParts.shift()
  }
  return [...fromParts.map(() => '..'), ...toParts].join('/')
}

// Keep both names so `path.normalize` call sites and the explicit helper work.
export { normalize as normalizePathInternal }

const path = {
  basename,
  delimiter,
  dirname,
  extname,
  isAbsolute,
  join,
  normalize: normalizePath,
  relative,
  resolve,
  sep,
}

export default path
