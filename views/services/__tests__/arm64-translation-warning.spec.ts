import type { ReactNode } from 'react'
import type { ButtonData } from 'views/components/etc/modal'

import { describe, it, expect, vi, afterEach, type Mock } from 'vitest'

import {
  isTranslatedNonArm64Build,
  shouldShowArchitectureMismatchDialog,
} from '../arm64-translation-warning-utils'

type ToggleModal = (title: ReactNode, content: ReactNode, footer: ButtonData[]) => void

interface LoadServiceOptions {
  arch?: NodeJS.Architecture
  runningUnderARM64Translation?: unknown
  dismissedVersion?: string
}

const originalProcessArchDescriptor = Object.getOwnPropertyDescriptor(process, 'arch')

const loadService = async (options: LoadServiceOptions = {}) => {
  vi.resetModules()
  vi.useFakeTimers()

  const { arch = 'x64', dismissedVersion = '' } = options
  Object.defineProperty(process, 'arch', {
    ...originalProcessArchDescriptor,
    configurable: true,
    value: arch,
  })
  const runningUnderARM64Translation =
    'runningUnderARM64Translation' in options ? options.runningUnderARM64Translation : true
  const config = {
    get: vi.fn((_path: string, fallback: string) => dismissedVersion || fallback),
    set: vi.fn((_path: string, _value: string) => undefined),
  }
  const openExternal = vi.fn((_url: string) => Promise.resolve())
  const toggleModal = vi.fn((_title: ReactNode, _content: ReactNode, _footer: ButtonData[]) => {
    // noop
  }) satisfies Mock<ToggleModal>
  const t = vi.fn((key: string, options?: { arch?: string }) =>
    options?.arch ? `${key} ${options.arch}` : key,
  )

  vi.doMock('@electron/remote', () => ({
    app: { runningUnderARM64Translation },
  }))
  vi.doMock('electron', () => ({
    shell: { openExternal },
  }))
  vi.doMock('views/env', () => ({
    config,
    POI_VERSION: '11.1.0',
  }))
  vi.doMock('views/env-parts/i18next', () => ({
    default: { t },
  }))
  vi.doMock('views/env-parts/modal', () => ({
    toggleModal,
  }))

  const serviceModule: unknown = await import('../arm64-translation-warning')
  if (typeof serviceModule !== 'object' || serviceModule === null) {
    throw new Error('Expected ARM64 warning module')
  }
  const showArchitectureMismatchDialog = Reflect.get(
    serviceModule,
    'showArchitectureMismatchDialog',
  )
  if (typeof showArchitectureMismatchDialog !== 'function') {
    throw new Error('Expected showArchitectureMismatchDialog export')
  }
  return { config, openExternal, showArchitectureMismatchDialog, toggleModal }
}

describe('ARM64 translation warning', () => {
  afterEach(() => {
    if (originalProcessArchDescriptor) {
      Object.defineProperty(process, 'arch', originalProcessArchDescriptor)
    } else {
      Reflect.deleteProperty(process, 'arch')
    }
    vi.useRealTimers()
    vi.doUnmock('@electron/remote')
    vi.doUnmock('electron')
    vi.doUnmock('views/env')
    vi.doUnmock('views/env-parts/i18next')
    vi.doUnmock('views/env-parts/modal')
  })

  it('detects non-arm64 builds running under ARM64 translation', () => {
    expect(isTranslatedNonArm64Build('x64', true)).toBe(true)
    expect(isTranslatedNonArm64Build('ia32', true)).toBe(true)
  })

  it('does not warn native ARM64 builds or untranslated builds', () => {
    expect(isTranslatedNonArm64Build('arm64', true)).toBe(false)
    expect(isTranslatedNonArm64Build('x64', false)).toBe(false)
    expect(isTranslatedNonArm64Build('arm64', false)).toBe(false)
  })

  it('shows again when the current version differs from the dismissed version', () => {
    expect(shouldShowArchitectureMismatchDialog('x64', true, '', '11.1.0')).toBe(true)
    expect(shouldShowArchitectureMismatchDialog('x64', true, '11.0.0', '11.1.0')).toBe(true)
    expect(shouldShowArchitectureMismatchDialog('x64', true, '11.1.0', '11.1.0')).toBe(false)
  })

  it('shows the modal when a translated non-arm64 version has not been dismissed', async () => {
    const { showArchitectureMismatchDialog, toggleModal } = await loadService()

    showArchitectureMismatchDialog()

    expect(toggleModal).toHaveBeenCalledTimes(1)
  })

  it('does not show the modal for native ARM64 builds', async () => {
    const { showArchitectureMismatchDialog, toggleModal } = await loadService({ arch: 'arm64' })

    showArchitectureMismatchDialog()

    expect(toggleModal).not.toHaveBeenCalled()
  })

  it('does not show the modal when the Electron translation flag is falsey', async () => {
    const { showArchitectureMismatchDialog, toggleModal } = await loadService({
      runningUnderARM64Translation: undefined,
    })

    showArchitectureMismatchDialog()

    expect(toggleModal).not.toHaveBeenCalled()
  })

  it('does not show the modal after dismissal for the current version', async () => {
    const { showArchitectureMismatchDialog, toggleModal } = await loadService({
      dismissedVersion: '11.1.0',
    })

    showArchitectureMismatchDialog()

    expect(toggleModal).not.toHaveBeenCalled()
  })

  it('opens download and dismisses the current version from modal actions', async () => {
    const { config, openExternal, showArchitectureMismatchDialog, toggleModal } =
      await loadService()

    showArchitectureMismatchDialog()

    const footer = toggleModal.mock.calls[0]?.[2]
    if (!footer) {
      throw new Error('Expected ARM64 warning modal footer')
    }
    const [downloadButton, dismissButton] = footer
    if (!downloadButton || !dismissButton) {
      throw new Error('Expected download and dismissal buttons')
    }

    expect(downloadButton.name).toBe('Download ARM64 version')
    expect(dismissButton.name).toBe("Don't show again for this version")

    Reflect.apply(downloadButton.func, undefined, [])
    Reflect.apply(dismissButton.func, undefined, [])

    expect(openExternal).toHaveBeenCalledWith('https://poi.moe/download')
    expect(config.set).toHaveBeenCalledWith(
      'poi.misc.arm64TranslationWarningDismissedVersion',
      '11.1.0',
    )
  })
})
