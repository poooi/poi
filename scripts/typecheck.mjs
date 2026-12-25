#!/usr/bin/env node
// Type-checks the app and Storybook projects side by side. Output is buffered
// per project so their diagnostics don't interleave.
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
// TypeScript 7, installed under an alias because the linters still need the 6.x API.
// Its exports map hides bin/tsc, so locate it through package.json.
const nativePackage = createRequire(import.meta.url).resolve('@typescript/native/package.json')
const tsc = path.join(path.dirname(nativePackage), 'bin/tsc')
const projects = ['tsconfig.json', '.storybook/tsconfig.json']

const check = (project) =>
  new Promise((resolve, reject) => {
    const args = [tsc, '--noEmit', '--skipLibCheck', '-p', project]
    if (process.stdout.isTTY) args.push('--pretty')
    const child = spawn(process.execPath, args, { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] })
    const chunks = []
    child.stdout.on('data', (chunk) => chunks.push(chunk))
    child.stderr.on('data', (chunk) => chunks.push(chunk))
    child.on('error', reject)
    child.on('close', (code) => {
      console.info(`${project}: ${code === 0 ? 'ok' : 'failed'}`)
      process.stdout.write(Buffer.concat(chunks))
      // A null code means tsc was killed by a signal, e.g. out of memory.
      resolve(code === 0)
    })
  })

const results = await Promise.all(projects.map(check))
if (!results.every(Boolean)) process.exitCode = 1
