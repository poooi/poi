import type { McpOperation } from 'lib/mcp-bridge-contract'

import { createTabSwitchAction } from 'views/redux/actions/ui'
import { describe, expect, it, vi } from 'vitest'

import { handleMcpCommand, type McpCommandHost } from '../commands'

const createHost = (allowed: McpOperation[] = ['screenshot', 'navigation', 'appControl']) => {
  const host = {
    isAllowed: (operation: McpOperation) => allowed.includes(operation),
    getState: () => ({
      info: { fleets: [{ api_id: 1 }, { api_id: 2 }] },
      plugins: [
        { id: 'poi-plugin-a', enabled: true },
        { id: 'poi-plugin-off', enabled: false },
      ],
    }),
    dispatch: vi.fn(),
    openSettings: vi.fn(),
    focusPlugin: vi.fn(),
    captureGame: vi.fn(async () => ({
      dataURL: 'data:image/png;base64,AA==',
      width: 2,
      height: 1,
    })),
    refreshGame: vi.fn(),
  }
  // The state stub carries only the fields the commands read.
  // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
  return { host: host as unknown as McpCommandHost, mocks: host }
}

describe('MCP renderer commands', () => {
  it('ignores requests without a numeric id', async () => {
    const { host } = createHost()
    await expect(handleMcpCommand({ command: 'refreshGame' }, host)).resolves.toBeUndefined()
    await expect(handleMcpCommand(null, host)).resolves.toBeUndefined()
  })

  it('refuses unknown commands and commands that are not allowed', async () => {
    const { host, mocks } = createHost([])
    await expect(handleMcpCommand({ id: 1, command: 'hack' }, host)).resolves.toEqual({
      id: 1,
      ok: false,
      error: 'Unknown command: hack',
    })
    const reply = await handleMcpCommand({ id: 2, command: 'refreshGame', args: {} }, host)
    expect(reply).toMatchObject({ id: 2, ok: false })
    expect(mocks.refreshGame).not.toHaveBeenCalled()
  })

  it('captures the game', async () => {
    const { host } = createHost()
    await expect(
      handleMcpCommand({ id: 1, command: 'captureGame', args: {} }, host),
    ).resolves.toEqual({
      id: 1,
      ok: true,
      result: { dataURL: 'data:image/png;base64,AA==', width: 2, height: 1 },
    })
  })

  it('switches to a fleet by its 1-based number', async () => {
    const { host, mocks } = createHost()
    const reply = await handleMcpCommand(
      { id: 1, command: 'navigate', args: { target: 'fleet', fleet: 2 } },
      host,
    )
    expect(reply).toEqual({ id: 1, ok: true, result: { ok: true } })
    expect(mocks.dispatch).toHaveBeenCalledWith(
      createTabSwitchAction({ tabInfo: { activeMainTab: 'ship-view', activeFleetId: 1 } }),
    )

    const outOfRange = await handleMcpCommand(
      { id: 2, command: 'navigate', args: { target: 'fleet', fleet: 3 } },
      host,
    )
    expect(outOfRange).toEqual({ id: 2, ok: false, error: 'fleet must be between 1 and 2' })
  })

  it('opens the overview, settings and enabled plugins', async () => {
    const { host, mocks } = createHost()
    await handleMcpCommand({ id: 1, command: 'navigate', args: { target: 'overview' } }, host)
    expect(mocks.dispatch).toHaveBeenCalledWith(
      createTabSwitchAction({ tabInfo: { activeMainTab: 'main-view' } }),
    )
    await handleMcpCommand({ id: 2, command: 'navigate', args: { target: 'settings' } }, host)
    expect(mocks.openSettings).toHaveBeenCalled()
    await handleMcpCommand(
      { id: 3, command: 'navigate', args: { target: 'plugin', plugin: 'poi-plugin-a' } },
      host,
    )
    expect(mocks.focusPlugin).toHaveBeenCalledWith('poi-plugin-a')

    const disabled = await handleMcpCommand(
      { id: 4, command: 'navigate', args: { target: 'plugin', plugin: 'poi-plugin-off' } },
      host,
    )
    expect(disabled).toEqual({
      id: 4,
      ok: false,
      error: 'Unknown or disabled plugin "poi-plugin-off". Enabled: poi-plugin-a',
    })
    expect(mocks.focusPlugin).toHaveBeenCalledTimes(1)
  })

  it('reloads the game page', async () => {
    const { host, mocks } = createHost()
    await handleMcpCommand({ id: 1, command: 'refreshGame', args: {} }, host)
    expect(mocks.refreshGame).toHaveBeenCalledOnce()
  })

  it('reads plugin data only when that switch is on', async () => {
    const refused = await handleMcpCommand({ id: 9, command: 'listPluginData' }, createHost().host)
    expect(refused).toMatchObject({ ok: false, error: expect.stringContaining('not allowed') })
    const { host } = createHost(['pluginData'])
    await expect(handleMcpCommand({ id: 9, command: 'listPluginData' }, host)).resolves.toEqual({
      id: 9,
      ok: true,
      result: [],
    })
    await expect(
      handleMcpCommand({ id: 9, command: 'readPluginData', args: { plugin: 'x' } }, host),
    ).resolves.toMatchObject({ ok: false, error: expect.stringContaining('offers no data') })
  })
})
