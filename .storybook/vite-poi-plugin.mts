import type { Plugin } from 'vite'

import fs from 'node:fs'
import path from 'node:path'

const VIRTUAL_MODULE_ID = 'virtual:poi-assets'
const RESOLVED_VIRTUAL_MODULE_ID = `\0${VIRTUAL_MODULE_ID}`

const CONTENT_TYPES: Record<string, string> = {
  '.css': 'text/css',
  '.eot': 'application/vnd.ms-fontobject',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
  '.wav': 'audio/wav',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
}

function collectAssets(repoRoot: string): string[] {
  const assetsDir = path.join(repoRoot, 'assets')
  const entries = fs.readdirSync(assetsDir, { recursive: true, withFileTypes: true })
  const files: string[] = []

  for (const entry of entries) {
    if (!entry.isFile()) continue
    const absolutePath = path.join(entry.parentPath, entry.name)
    files.push(path.relative(repoRoot, absolutePath).split(path.sep).join('/'))
  }

  return files.sort()
}

/**
 * Exposes the real on-disk asset inventory to the browser shims without
 * relying on `glob` (whose Windows escaping rules are easy to get wrong).
 */
export function poiAssetsPlugin(repoRoot: string): Plugin {
  const assetsDir = path.join(repoRoot, 'assets')
  const assetFiles = collectAssets(repoRoot)
  let outputDir = path.join(repoRoot, 'storybook-static')

  return {
    name: 'poi-assets',
    enforce: 'pre',
    configResolved(config) {
      outputDir = path.resolve(config.root, config.build.outDir)
    },
    configureServer(server) {
      // Register after Vite's own middlewares: module CSS imports must be
      // transformed before a raw `/assets/*.css` request is served.
      return () => {
        server.middlewares.use((request, response, next) => {
          if (!request.url) return next()
          const { pathname } = new URL(request.url, 'http://localhost')
          if (!pathname.startsWith('/assets/')) return next()

          const relativePath = decodeURIComponent(pathname.slice('/assets/'.length))
          const filePath = path.resolve(assetsDir, relativePath)
          if (!filePath.startsWith(`${assetsDir}${path.sep}`)) return next()

          fs.stat(filePath, (error, stats) => {
            if (error || !stats.isFile()) return next()
            response.setHeader(
              'Content-Type',
              CONTENT_TYPES[path.extname(filePath).toLowerCase()] ?? 'application/octet-stream',
            )
            fs.createReadStream(filePath).pipe(response)
          })
        })
      }
    },
    closeBundle() {
      // Storybook's staticDirs would shadow Vite's CSS module transforms in
      // dev, so the same directory is copied into the static build here.
      fs.cpSync(assetsDir, path.join(outputDir, 'assets'), { recursive: true })
    },
    load(id) {
      if (id !== RESOLVED_VIRTUAL_MODULE_ID) return undefined
      return `export const ASSET_FILES = new Set(${JSON.stringify(assetFiles)})`
    },
    resolveId(id) {
      if (id === VIRTUAL_MODULE_ID) return RESOLVED_VIRTUAL_MODULE_ID
      return undefined
    },
  }
}
