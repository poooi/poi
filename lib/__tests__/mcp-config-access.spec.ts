import { describe, expect, it } from 'vitest'

import {
  checkMcpConfigWrite,
  isMcpConfigPathAllowed,
  redactMcpConfigValue,
} from '../mcp-config-access'

describe('MCP config access', () => {
  it.each([
    'poi.appearance',
    'poi.appearance.theme',
    'poi.content.muted',
    'poi.notify.expedition.enabled',
    'poi.misc.language',
  ])('allows %s', (path) => {
    expect(isMcpConfigPathAllowed(path)).toBe(true)
  })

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
    'poi.appearance.background',
    'poi.notify.expedition.audio',
    'poi.appearanceX',
    'poi.appearance.__proto__.polluted',
    'poi.appearance..theme',
    'poi.appearance.constructor',
  ])('refuses %s', (path) => {
    expect(isMcpConfigPathAllowed(path)).toBe(false)
  })

  it('takes a value of the type the setting already holds', () => {
    expect(checkMcpConfigWrite('poi.appearance.zoom', 1.25, 1)).toBeUndefined()
    expect(checkMcpConfigWrite('poi.appearance.theme', 'light', 'dark')).toBeUndefined()
    expect(checkMcpConfigWrite('poi.appearance.zoom', '2', 1)).toMatch(/holds a number/)
    expect(checkMcpConfigWrite('poi.appearance', true, { zoom: 1 })).toMatch(/holds a object/)
  })

  it('refuses values that are not one plain setting', () => {
    expect(checkMcpConfigWrite('poi.appearance.zoom', Number.NaN, 1)).toBeDefined()
    expect(checkMcpConfigWrite('poi.appearance.zoom', { a: 1 }, 1)).toBeDefined()
    expect(checkMcpConfigWrite('poi.appearance.zoom', null, 1)).toBeDefined()
  })

  it('only writes true or false to a setting that is not set yet', () => {
    expect(checkMcpConfigWrite('poi.marriageDelta.enable', true, undefined)).toBeUndefined()
    expect(checkMcpConfigWrite('poi.marriageDelta.enable', 'yes', undefined)).toBeDefined()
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
