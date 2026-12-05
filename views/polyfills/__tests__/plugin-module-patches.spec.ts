import { execFileSync } from 'child_process'
import path from 'path'
import { fileURLToPath } from 'url'
import { describe, expect, it } from 'vitest'

const root = fileURLToPath(new URL('../../../', import.meta.url))
const fixture = path.join(
  root,
  'views',
  'polyfills',
  '__tests__',
  'fixtures',
  'verify-host-patches.cjs',
)

describe('lazy plugin module patches', () => {
  it('patches the host packages through the existing wrappers even when a private copy loads first', () => {
    const env = { ...process.env }
    delete env.ELECTRON_RUN_AS_NODE

    const output = execFileSync(process.execPath, [fixture], {
      cwd: root,
      env,
      encoding: 'utf8',
    })

    expect(JSON.parse(output)).toEqual({
      privateCopyIsHostCopy: false,
      privateCopyPatched: false,
      hostWindow: {
        listPreserved: true,
        variableSizeList: true,
        fixedSizeList: true,
        gridPreserved: true,
      },
      reactBootstrap: {
        overlayTrigger: true,
        overlayTriggerReplaced: true,
        modal: true,
        dropdown: true,
      },
      reactI18next: {
        translate: true,
        namespacesConsumer: true,
      },
      autoSizer: {
        defaultExport: true,
        esModule: true,
      },
      reselect: {
        defaultMemoize: true,
      },
    })
  }, 30_000)
})
