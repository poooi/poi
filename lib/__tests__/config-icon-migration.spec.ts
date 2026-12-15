import { describe, it, expect, vi } from 'vitest'

import type { ConfigInstance } from '../config'

const mockStoredConfig = vi.hoisted(() => ({ value: {} as unknown }))

vi.mock('fs-extra', () => {
  const fs = {
    accessSync: vi.fn(),
    writeFileSync: vi.fn(),
    renameSync: vi.fn(),
    constants: {},
  }
  return { ...fs, default: fs }
})
vi.mock('cson', () => {
  const parseCSONFile = vi.fn(() => mockStoredConfig.value)
  const stringify = vi.fn(() => 'CSON Stringified')
  return { parseCSONFile, stringify, default: { parseCSONFile, stringify } }
})

describe('stored icon settings at startup', () => {
  it.each([
    [{ svgicon: true }, 'classic', 'classic'],
    [{ svgicon: false }, 'reconstructed', 'reconstructed'],
    [{}, 'reconstructed', 'reconstructed'],
    [{ svgicon: true, resourceIcons: 'game' }, 'classic', 'game'],
    [{ svgicon: false, resourceIcons: 'game' }, 'reconstructed', 'game'],
    [{ svgicon: false, equipmentIcons: 'game' }, 'game', 'reconstructed'],
    [{ equipmentIcons: 'classic', resourceIcons: 'reconstructed' }, 'classic', 'reconstructed'],
  ])('loads %j before applying defaults', async (appearance, equipment, resource) => {
    mockStoredConfig.value = { poi: { appearance } }
    vi.resetModules()
    const config: ConfigInstance = (await import('../config')).default
    const { default: fs } = await import('fs-extra')
    const { default: CSON } = await import('cson')
    expect(config.get('poi.appearance.equipmentIcons')).toBe(equipment)
    expect(config.get('poi.appearance.resourceIcons')).toBe(resource)
    expect(config.get('poi.appearance')).not.toHaveProperty('svgicon')
    if ('svgicon' in appearance) {
      // The migration only schedules a save; write it out now.
      expect(config.hasPendingSave()).toBe(true)
      config.flushSync()
      expect(fs.writeFileSync).toHaveBeenCalled()
      expect(CSON.stringify).toHaveBeenCalledWith(
        expect.objectContaining({
          poi: expect.objectContaining({
            appearance: expect.objectContaining({
              equipmentIcons: equipment,
              resourceIcons: resource,
            }),
          }),
        }),
        undefined,
        2,
      )
    }
  })
})
