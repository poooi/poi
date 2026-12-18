import { get } from 'lodash'
import { describe, expect, it } from 'vitest'

import {
  checkMcpConfigWrite,
  isMcpConfigPathAllowed,
  redactMcpConfigValue,
} from '../mcp-config-access'

describe('MCP config access', () => {
  it.each(['poi.appearance', 'poi.appearance.theme', 'poi.notify.expedition.enabled'])(
    'allows %s',
    (path) => {
      expect(isMcpConfigPathAllowed(path)).toBe(true)
    },
  )

  it.each([
    '',
    'poi',
    'poi.mcp',
    'poi.mcp.token',
    'poi.mcp.allow.screenshot',
    'proxy',
    'proxy.http.password',
    'plugin.some-plugin.apiKey',
    'poi.misc',
    'poi.misc.cache.path',
    'poi.content',
    'poi.content.resizable',
    'poi.content.muted',
    'poi.content.alwaysOnTop',
    'poi.misc.language',
    'poi.appearance.background',
    'poi.notify.expedition.audio',
    'poi.appearanceX',
    'poi.appearance.__proto__.polluted',
    'poi.appearance..theme',
    'poi.appearance.constructor',
  ])('refuses %s', (path) => {
    expect(isMcpConfigPathAllowed(path)).toBe(false)
  })

  const config = {
    poi: {
      appearance: { zoom: 1, theme: 'dark' },
      tabarea: { mainpanelwidth: { px: 0, percent: 60 } },
      mainpanel: { layout: { lg: [{ i: 'fleet', x: 0 }] } },
    },
  }
  const read = (path: string): unknown => get(config, path)

  it('takes a value of the type the setting already holds', () => {
    expect(checkMcpConfigWrite('poi.appearance.zoom', 1.25, read)).toBeUndefined()
    expect(checkMcpConfigWrite('poi.appearance.theme', 'light', read)).toBeUndefined()
    expect(checkMcpConfigWrite('poi.tabarea.mainpanelwidth.percent', 50, read)).toBeUndefined()
    expect(checkMcpConfigWrite('poi.appearance.zoom', '2', read)).toMatch(/holds a number/)
    expect(checkMcpConfigWrite('poi.appearance', true, read)).toMatch(/holds a object/)
  })

  it('refuses values that are not one plain setting', () => {
    expect(checkMcpConfigWrite('poi.appearance.zoom', Number.NaN, read)).toBeDefined()
    expect(checkMcpConfigWrite('poi.appearance.zoom', { a: 1 }, read)).toBeDefined()
    expect(checkMcpConfigWrite('poi.appearance.zoom', null, read)).toBeDefined()
  })

  it('only writes true or false to a setting that is not set yet', () => {
    expect(checkMcpConfigWrite('poi.marriageDelta.enable', true, read)).toBeUndefined()
    expect(checkMcpConfigWrite('poi.marriageDelta.enable', 'yes', read)).toBeDefined()
  })

  it('refuses writes that would turn a setting or list into a group', () => {
    // An unset child of a string setting, at any depth.
    expect(checkMcpConfigWrite('poi.appearance.theme.foo', true, read)).toMatch(/inside a group/)
    expect(checkMcpConfigWrite('poi.appearance.theme.foo.bar', true, read)).toMatch(
      /inside a group/,
    )
    // lodash reads a string's length, so this looks like a number setting.
    expect(checkMcpConfigWrite('poi.appearance.theme.length', 3, read)).toMatch(/inside a group/)
    // Into a list.
    expect(checkMcpConfigWrite('poi.mainpanel.layout.lg.0.x', 1, read)).toMatch(/inside a group/)
  })

  it('drops keys that name local files when reading a group', () => {
    expect(
      redactMcpConfigValue({
        theme: 'dark',
        background: 'C:/bg.png',
        nested: { audio: 'C:/a.mp3', enabled: true },
        list: [{ path: 'x', id: 1 }],
      }),
    ).toEqual({ theme: 'dark', nested: { enabled: true }, list: [{ id: 1 }] })
  })
})
