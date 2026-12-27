import { describe, expect, it, vi } from 'vitest'

import { findPluginName } from '../sentry'

vi.mock('@sentry/electron', () => ({}))

const eventOf = (...filenames: string[]) => ({
  exception: { values: [{ stacktrace: { frames: filenames.map((filename) => ({ filename })) } }] },
})

describe('findPluginName', () => {
  it('finds the plugin on Windows and POSIX paths', () => {
    expect(
      findPluginName(eventOf('C:\\poi\\plugins\\node_modules\\poi-plugin-report\\index.js')),
    ).toBe('poi-plugin-report')
    expect(findPluginName(eventOf('/poi/plugins/node_modules/poi-plugin-report/index.js'))).toBe(
      'poi-plugin-report',
    )
  })

  it('includes the scope of scoped plugins', () => {
    expect(
      findPluginName(eventOf('C:\\poi\\plugins\\node_modules\\@scope\\poi-plugin-x\\index.js')),
    ).toBe('@scope/poi-plugin-x')
    expect(findPluginName(eventOf('/poi/plugins/node_modules/@scope/poi-plugin-x/index.js'))).toBe(
      '@scope/poi-plugin-x',
    )
  })

  it('picks the plugin nearest to the throw', () => {
    expect(
      findPluginName(
        eventOf(
          '/poi/plugins/node_modules/poi-plugin-outer/index.js',
          '/poi/views/env-parts/data-resolver.js',
          '/poi/plugins/node_modules/poi-plugin-inner/index.js',
          '/poi/node_modules/lodash/lodash.js',
        ),
      ),
    ).toBe('poi-plugin-inner')
  })

  it('ignores errors without plugin frames', () => {
    expect(findPluginName(eventOf('/poi/node_modules/redux/redux.js'))).toBeUndefined()
    expect(findPluginName({})).toBeUndefined()
  })
})
