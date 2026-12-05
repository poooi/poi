import { Module } from 'node:module'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { configState, configListeners, browserWindow } = vi.hoisted(() => {
  const configState: Record<string, unknown> = {}
  const configListeners = new Set<(path: string, value: unknown) => void>()
  const browserWindow = {
    handlers: new Map<string, () => void>(),
    setBackgroundColor: vi.fn(),
    setVibrancy: vi.fn(),
    setBackgroundMaterial: vi.fn(),
    isVisible: vi.fn(() => true),
    on(event: string, callback: () => void) {
      this.handlers.set(event, callback)
    },
  }
  return { configState, configListeners, browserWindow }
})

vi.mock('@electron/remote', () => ({
  getGlobal: (name: string) => (name === 'EXROOT' ? '/tmp/exroot' : undefined),
  getCurrentWindow: () => browserWindow,
}))

vi.mock('fs-extra', () => ({
  accessSync: vi.fn(),
  ensureFileSync: vi.fn(),
}))

vi.mock('../utils/tools', () => ({
  fileUrl: (value: string) => `file://${value}`,
}))

vi.mock('assets/data/theme.json', () => ({
  default: ['light', 'dark'],
}))

vi.mock('../config', () => ({
  config: {
    get: (path: string, fallback: unknown) => configState[path] ?? fallback,
    set: (path: string, value: unknown) => {
      configState[path] = value
    },
    setDefault: (path: string, value: unknown) => {
      configState[path] ??= value
    },
    addListener: (_event: string, callback: (path: string, value: unknown) => void) => {
      configListeners.add(callback)
    },
    removeListener: (_event: string, callback: (path: string, value: unknown) => void) => {
      configListeners.delete(callback)
    },
  },
}))

class FakeElement {
  id = ''
  rel = ''
  href = ''
  className = ''
  style: Record<string, string> = {}
  attributes: Record<string, string> = {}
  children: FakeElement[] = []
  parent: FakeElement | null = null
  tagName: string

  constructor(tagName: string) {
    this.tagName = tagName
  }

  setAttribute(name: string, value: string) {
    this.attributes[name] = value
    if (name === 'id') this.id = value
    if (name === 'href') this.href = value
    if (name === 'rel') this.rel = value
  }

  getAttribute(name: string) {
    return this.attributes[name] ?? null
  }

  appendChild(child: FakeElement) {
    child.parent = this
    this.children.push(child)
    return child
  }

  remove() {
    if (!this.parent) return
    this.parent.children = this.parent.children.filter((item) => item !== this)
    this.parent = null
  }

  findById(id: string): FakeElement | null {
    if (this.id === id) return this
    for (const child of this.children) {
      const found = child.findById(id)
      if (found) return found
    }
    return null
  }
}

const createDocument = ({ readyState = 'complete', body = true } = {}) => {
  const head = new FakeElement('head')
  const documentElement = new FakeElement('html')
  const listeners = new Map<string, Set<() => void>>()
  const doc = {
    readyState,
    head,
    body: body ? new FakeElement('body') : null,
    documentElement,
    createElement: (tagName: string) => new FakeElement(tagName),
    querySelector: (selector: string) => {
      if (!selector.startsWith('#')) return null
      return head.findById(selector.slice(1)) ?? doc.body?.findById(selector.slice(1)) ?? null
    },
    addEventListener: (event: string, callback: () => void) => {
      const callbacks = listeners.get(event) ?? new Set()
      callbacks.add(callback)
      listeners.set(event, callbacks)
    },
    dispatch: (event: string) => {
      for (const callback of listeners.get(event) ?? []) callback()
    },
  }
  return doc
}

const flush = () => Promise.resolve()

// Node does not expose the private resolver in its public typings.
// eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
const moduleInternals = Module as typeof Module & {
  _resolveFilename: (
    request: string,
    parent: NodeModule | undefined,
    isMain: boolean,
    options?: { paths?: string[] },
  ) => string
}

const stubWindow = (document: ReturnType<typeof createDocument>) => {
  const fakeWindow = {
    document,
    isDarkTheme: false,
    applyTheme: vi.fn(),
    dispatchEvent: vi.fn(),
  }
  vi.stubGlobal('window', fakeWindow)
  return fakeWindow
}

describe('renderer theme focus handling', () => {
  let doc: ReturnType<typeof createDocument>

  beforeEach(() => {
    vi.resetModules()
    vi.clearAllMocks()
    const resolveFilename = moduleInternals._resolveFilename
    vi.spyOn(moduleInternals, '_resolveFilename').mockImplementation(
      (request, parent, isMain, options) =>
        request === 'assets/css/blueprint-vibrant.css'
          ? '/tmp/blueprint-vibrant.css'
          : resolveFilename(request, parent, isMain, options),
    )
    configState['poi.appearance.theme'] = 'dark'
    configState['poi.appearance.vibrant'] = 0
    configState['poi.appearance.colorblindFilter'] = null
    configState['poi.appearance.background'] = null
    configListeners.clear()
    browserWindow.handlers.clear()
    browserWindow.isVisible.mockReturnValue(true)

    doc = createDocument()
    stubWindow(doc)
    vi.stubGlobal('document', doc)
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('re-asserts released native appearance quietly for default appearance on focus', async () => {
    vi.spyOn(process, 'platform', 'get').mockReturnValue('darwin')

    await import('../theme')
    await flush()

    const customCss = doc.querySelector('#custom-css')!
    const setAttribute = vi.spyOn(customCss, 'setAttribute')
    const href = customCss.getAttribute('href')
    const bodyClass = doc.body?.className
    vi.mocked(window.dispatchEvent).mockClear()
    browserWindow.setBackgroundColor.mockClear()
    browserWindow.setVibrancy.mockClear()
    browserWindow.setBackgroundMaterial.mockClear()

    browserWindow.handlers.get('focus')?.()

    expect(browserWindow.setBackgroundColor).toHaveBeenCalledTimes(1)
    expect(browserWindow.setBackgroundColor).toHaveBeenCalledWith('#000000')
    expect(browserWindow.setVibrancy).toHaveBeenCalledTimes(1)
    expect(browserWindow.setVibrancy).toHaveBeenCalledWith('under-window')
    expect(browserWindow.setBackgroundMaterial).not.toHaveBeenCalled()
    expect(window.dispatchEvent).not.toHaveBeenCalled()
    expect(setAttribute).not.toHaveBeenCalled()
    expect(customCss.getAttribute('href')).toBe(href)
    expect(doc.body?.className).toBe(bodyClass)
    expect(window.isDarkTheme).toBe(true)
  })

  it('re-asserts released Windows material quietly for default appearance on focus', async () => {
    vi.spyOn(process, 'platform', 'get').mockReturnValue('win32')

    await import('../theme')
    await flush()

    const customCss = doc.querySelector('#custom-css')!
    const setAttribute = vi.spyOn(customCss, 'setAttribute')
    const href = customCss.getAttribute('href')
    vi.mocked(window.dispatchEvent).mockClear()
    browserWindow.setBackgroundColor.mockClear()
    browserWindow.setVibrancy.mockClear()
    browserWindow.setBackgroundMaterial.mockClear()

    browserWindow.handlers.get('focus')?.()

    expect(browserWindow.setBackgroundColor).toHaveBeenCalledTimes(1)
    expect(browserWindow.setBackgroundColor).toHaveBeenCalledWith('#000000')
    expect(browserWindow.setBackgroundMaterial).toHaveBeenCalledTimes(1)
    expect(browserWindow.setBackgroundMaterial).toHaveBeenCalledWith('none')
    expect(browserWindow.setVibrancy).not.toHaveBeenCalled()
    expect(window.dispatchEvent).not.toHaveBeenCalled()
    expect(setAttribute).not.toHaveBeenCalled()
    expect(customCss.getAttribute('href')).toBe(href)
  })

  it.each([
    [1, '#00000000'],
    [2, '#000000'],
  ])('keeps released focus behavior for appearance mode %i', async (vibrant, backgroundColor) => {
    configState['poi.appearance.theme'] = 'light'
    configState['poi.appearance.vibrant'] = vibrant
    vi.spyOn(process, 'platform', 'get').mockReturnValue('darwin')

    await import('../theme')
    await flush()

    const customCss = doc.querySelector('#custom-css')!
    const setAttribute = vi.spyOn(customCss, 'setAttribute')
    const bodyClass = doc.body?.className
    vi.mocked(window.dispatchEvent).mockClear()
    browserWindow.setBackgroundColor.mockClear()
    browserWindow.setVibrancy.mockClear()
    browserWindow.setBackgroundMaterial.mockClear()

    browserWindow.handlers.get('focus')?.()

    expect(window.dispatchEvent).toHaveBeenCalledTimes(1)
    const focusEvent = vi.mocked(window.dispatchEvent).mock.calls[0]?.[0]
    expect(focusEvent).toBeInstanceOf(Event)
    expect(focusEvent?.type).toBe('resize')
    expect(browserWindow.setBackgroundColor).toHaveBeenCalledTimes(1)
    expect(browserWindow.setBackgroundColor).toHaveBeenCalledWith(backgroundColor)
    expect(browserWindow.setVibrancy).toHaveBeenCalledTimes(1)
    expect(browserWindow.setVibrancy).toHaveBeenCalledWith('under-window')
    expect(browserWindow.setBackgroundMaterial).not.toHaveBeenCalled()
    expect(setAttribute).toHaveBeenCalledWith('href', 'file:///tmp/exroot/hack/custom.css')
    expect(doc.body?.className).toBe(bodyClass)
    expect(window.isDarkTheme).toBe(false)
  })

  it.each([
    [1, '#00000000', 'acrylic'],
    [2, '#000000', 'none'],
  ])(
    'keeps released Windows focus behavior for appearance mode %i',
    async (vibrant, backgroundColor, backgroundMaterial) => {
      configState['poi.appearance.theme'] = 'light'
      configState['poi.appearance.vibrant'] = vibrant
      vi.spyOn(process, 'platform', 'get').mockReturnValue('win32')

      await import('../theme')
      await flush()

      const customCss = doc.querySelector('#custom-css')!
      const setAttribute = vi.spyOn(customCss, 'setAttribute')
      vi.mocked(window.dispatchEvent).mockClear()
      browserWindow.setBackgroundColor.mockClear()
      browserWindow.setVibrancy.mockClear()
      browserWindow.setBackgroundMaterial.mockClear()

      browserWindow.handlers.get('focus')?.()

      expect(window.dispatchEvent).toHaveBeenCalledTimes(1)
      expect(browserWindow.setBackgroundColor).toHaveBeenCalledTimes(1)
      expect(browserWindow.setBackgroundColor).toHaveBeenCalledWith(backgroundColor)
      expect(browserWindow.setBackgroundMaterial).toHaveBeenCalledTimes(1)
      expect(browserWindow.setBackgroundMaterial).toHaveBeenCalledWith(backgroundMaterial)
      expect(browserWindow.setVibrancy).not.toHaveBeenCalled()
      expect(setAttribute).toHaveBeenCalledWith('href', 'file:///tmp/exroot/hack/custom.css')
      expect(window.isDarkTheme).toBe(false)
    },
  )

  it('keeps the released Windows visibility guard while reloading nondefault theme', async () => {
    configState['poi.appearance.theme'] = 'light'
    configState['poi.appearance.vibrant'] = 1
    vi.spyOn(process, 'platform', 'get').mockReturnValue('win32')
    browserWindow.isVisible.mockReturnValue(false)

    await import('../theme')
    await flush()

    const customCss = doc.querySelector('#custom-css')!
    const setAttribute = vi.spyOn(customCss, 'setAttribute')
    vi.mocked(window.dispatchEvent).mockClear()
    browserWindow.setBackgroundColor.mockClear()
    browserWindow.setVibrancy.mockClear()
    browserWindow.setBackgroundMaterial.mockClear()

    browserWindow.handlers.get('focus')?.()

    expect(window.dispatchEvent).toHaveBeenCalledTimes(1)
    expect(browserWindow.setBackgroundColor).not.toHaveBeenCalled()
    expect(browserWindow.setBackgroundMaterial).not.toHaveBeenCalled()
    expect(setAttribute).toHaveBeenCalledWith('href', 'file:///tmp/exroot/hack/custom.css')
    expect(window.isDarkTheme).toBe(false)
  })

  it('applies the pending theme once DOMContentLoaded fires instead of polling', async () => {
    doc = createDocument({ readyState: 'loading', body: false })
    stubWindow(doc)
    vi.stubGlobal('document', doc)
    vi.useFakeTimers()

    await import('../theme')

    expect(vi.getTimerCount()).toBe(0)
    expect(doc.body).toBeNull()

    doc.body = new FakeElement('body')
    doc.dispatch('DOMContentLoaded')

    expect(doc.body.className).toContain('bp6-dark')
    expect(doc.querySelector('#custom-css')).not.toBeNull()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('keeps the selected theme when the theme config changes', async () => {
    await import('../theme')
    await flush()

    for (const listener of configListeners) listener('poi.appearance.theme', 'light')

    expect(window.isDarkTheme).toBe(false)
    expect(doc.body?.className).not.toContain('bp6-dark')
  })
})
