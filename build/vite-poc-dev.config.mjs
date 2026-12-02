import viteReactWithPreamble from '@vitejs/plugin-react'
import { readFileSync, readdirSync } from 'node:fs'
import { builtinModules, createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { defineConfig } from 'vite'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const manifest = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'))
const packageNames = new Set(Object.keys(manifest.dependencies))
const builtins = new Set(builtinModules.flatMap((name) => [name, `node:${name}`]))
const requireFromRoot = createRequire(path.join(root, 'package.json'))
const importNames = new Map()
const observedNodeRequests = new Set()

const isNodeRequest = (id) => {
  const pkg = id.startsWith('@') ? id.split('/').slice(0, 2).join('/') : id.split('/')[0]
  return (
    id === 'electron' || id.startsWith('electron/') || builtins.has(id) || packageNames.has(pkg)
  )
}

const collectImportedNames = (directory) => {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const filename = path.join(directory, entry.name)
    if (entry.isDirectory()) {
      collectImportedNames(filename)
      continue
    }
    if (!/\.[jt]sx?$/.test(entry.name)) continue
    const source = ts.createSourceFile(
      filename,
      readFileSync(filename, 'utf8'),
      ts.ScriptTarget.Latest,
      true,
    )
    for (const statement of source.statements) {
      if (
        !ts.isImportDeclaration(statement) ||
        !ts.isStringLiteral(statement.moduleSpecifier) ||
        !statement.importClause ||
        statement.importClause.isTypeOnly ||
        !isNodeRequest(statement.moduleSpecifier.text)
      )
        continue
      const names = importNames.get(statement.moduleSpecifier.text) ?? new Set()
      const bindings = statement.importClause.namedBindings
      if (bindings && ts.isNamedImports(bindings)) {
        for (const element of bindings.elements) {
          if (!element.isTypeOnly) names.add(element.propertyName?.text ?? element.name.text)
        }
      }
      importNames.set(statement.moduleSpecifier.text, names)
    }
  }
}

collectImportedNames(path.join(root, 'views'))
collectImportedNames(path.join(root, 'lib'))

const exportsFor = (request) => {
  if (!observedNodeRequests.has(request) || !isNodeRequest(request)) return []
  let available = []
  try {
    const module = requireFromRoot(request)
    if (module && typeof module === 'object') available = Object.keys(module)
  } catch {
    // Electron modules only resolve in Electron's renderer process.
  }
  if (request.startsWith('electron')) {
    const declarations = readFileSync(requireFromRoot.resolve('electron/electron.d.ts'), 'utf8')
    available.push(...[...declarations.matchAll(/^\s+const (\w+):/gm)].map((match) => match[1]))
  }
  if (request === '@electron/remote') {
    const declarations = readFileSync(
      requireFromRoot.resolve('@electron/remote/index.d.ts'),
      'utf8',
    )
    available.push(
      ...[
        ...declarations.matchAll(/\bexport\s+(?:declare\s+)?(?:var|function|const|class)\s+(\w+)/g),
      ].map((match) => match[1]),
    )
  }
  return [...new Set([...available, ...(importNames.get(request) ?? [])])]
}

const requireBridge = {
  name: 'poi-electron-node-require',
  enforce: 'pre',
  resolveId(id) {
    if (id.startsWith('/__poi_node/')) {
      const requestPath = id.slice('/__poi_node/'.length).split('?', 1)[0]
      if (!requestPath.endsWith('.js')) return null
      const encodedRequest = requestPath.slice(0, -'.js'.length)
      let request
      try {
        request = decodeURIComponent(encodedRequest)
      } catch {
        return null
      }
      if (
        encodeURIComponent(request) !== encodedRequest ||
        !isNodeRequest(request) ||
        !observedNodeRequests.has(request)
      )
        return null
      return `\0poi-node:${request}`
    }
  },
  load(id) {
    if (!id.startsWith('\0poi-node:')) return
    const request = id.slice('\0poi-node:'.length)
    if (!isNodeRequest(request) || !observedNodeRequests.has(request)) return null
    const lines = [
      `const value = window.require(${JSON.stringify(request)})`,
      'export default value.default ?? value',
    ]
    for (const key of exportsFor(request)) {
      if (key !== 'default' && /^[A-Za-z_$][\w$]*$/.test(key)) {
        lines.push(`export const ${key} = value[${JSON.stringify(key)}]`)
      }
    }
    return lines.join('\n')
  },
  transform(code, id) {
    const filename = id.split('?')[0]
    const isDependencySource =
      filename.startsWith(path.join(root, 'node_modules')) &&
      !filename.includes(`${path.sep}.vite${path.sep}`)
    if (
      (!filename.startsWith(path.join(root, 'views')) &&
        !filename.startsWith(path.join(root, 'lib')) &&
        !isDependencySource) ||
      !/\.[jt]sx?$/.test(filename)
    )
      return
    const source = ts.createSourceFile(
      filename,
      code,
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX,
    )
    const replacements = []
    const addRequest = (literal) => {
      if (ts.isStringLiteral(literal) && isNodeRequest(literal.text)) {
        observedNodeRequests.add(literal.text)
        replacements.push({
          start: literal.getStart(source) + 1,
          end: literal.getEnd() - 1,
          value: `/__poi_node/${encodeURIComponent(literal.text)}.js`,
        })
      }
    }
    const addRelativeRequire = (node) => {
      const request = node.arguments[0]
      if (!request || !ts.isStringLiteral(request) || !request.text.startsWith('.')) return
      const resolved = path.resolve(path.dirname(filename), request.text)
      const isResolve =
        ts.isPropertyAccessExpression(node.expression) &&
        ts.isIdentifier(node.expression.expression) &&
        node.expression.expression.text === 'require' &&
        node.expression.name.text === 'resolve'
      const isRequire = ts.isIdentifier(node.expression) && node.expression.text === 'require'
      if (isRequire || isResolve) {
        replacements.push({
          start: node.getStart(source),
          end: node.getEnd(),
          value: `window.require${isResolve ? '.resolve' : ''}(${JSON.stringify(resolved)})`,
        })
      }
    }
    const visit = (node) => {
      if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
        addRequest(node.moduleSpecifier)
      } else if (
        ts.isCallExpression(node) &&
        node.expression.kind === ts.SyntaxKind.ImportKeyword
      ) {
        addRequest(node.arguments[0])
      } else if (ts.isCallExpression(node)) {
        addRelativeRequire(node)
      }
      ts.forEachChild(node, visit)
    }
    visit(source)
    if (replacements.length === 0) return
    let transformed = code
    for (const replacement of replacements.sort((a, b) => b.start - a.start)) {
      transformed =
        transformed.slice(0, replacement.start) +
        replacement.value +
        transformed.slice(replacement.end)
    }
    return { code: transformed, map: null }
  },
}

export default defineConfig({
  root,
  plugins: [requireBridge, viteReactWithPreamble({ jsxRuntime: 'classic' })],
  resolve: {
    alias: [
      { find: 'views/env', replacement: path.join(root, 'build/vite-poc-env-facade.mjs') },
      { find: /^\.\/env$/, replacement: path.join(root, 'build/vite-poc-env-facade.mjs') },
      {
        find: 'views/redux/create-store',
        replacement: path.join(root, 'build/vite-poc-store-facade.mjs'),
      },
      {
        find: 'views/create-store',
        replacement: path.join(root, 'build/vite-poc-store-facade.mjs'),
      },
      {
        find: /^\.\/create-store$/,
        replacement: path.join(root, 'build/vite-poc-store-facade.mjs'),
      },
      {
        find: 'views/env-parts/i18next',
        replacement: path.join(root, 'build/vite-poc-i18next-facade.mjs'),
      },
      {
        find: /^\.\/env-parts\/i18next$/,
        replacement: path.join(root, 'build/vite-poc-i18next-facade.mjs'),
      },
      { find: 'assets', replacement: path.join(root, 'assets') },
      { find: 'lib', replacement: path.join(root, 'lib') },
      { find: 'views', replacement: path.join(root, 'views') },
    ],
  },
  server: {
    host: '127.0.0.1',
    port: 5175,
    strictPort: true,
    hmr: { host: '127.0.0.1', clientPort: 5175 },
  },
  optimizeDeps: { noDiscovery: true, include: [], exclude: [...packageNames, 'electron'] },
})
