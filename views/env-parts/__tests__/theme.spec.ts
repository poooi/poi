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

    doc = createDocument()
    stubWindow(doc)
    vi.stubGlobal('document', doc)
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('does not reload theme CSS or synthesize resize when focus returns without vibrancy', async () => {
    await import('../theme')
    await flush()

    const customCss = doc.querySelector('#custom-css')
    const href = customCss?.getAttribute('href')
    const bodyClass = doc.body?.className
    vi.mocked(window.dispatchEvent).mockClear()
    browserWindow.setBackgroundColor.mockClear()
    browserWindow.setVibrancy.mockClear()

    browserWindow.handlers.get('focus')?.()

    expect(window.dispatchEvent).not.toHaveBeenCalled()
    expect(browserWindow.setBackgroundColor).not.toHaveBeenCalled()
    expect(browserWindow.setVibrancy).not.toHaveBeenCalled()
    expect(doc.querySelector('#custom-css')?.getAttribute('href')).toBe(href)
    expect(doc.body?.className).toBe(bodyClass)
    expect(window.isDarkTheme).toBe(true)
  })

  it('re-asserts native vibrancy on focus without touching the document theme', async () => {
    configState['poi.appearance.theme'] = 'light'
    configState['poi.appearance.vibrant'] = 1
    vi.spyOn(process, 'platform', 'get').mockReturnValue('darwin')

    await import('../theme')
    await flush()

    const href = doc.querySelector('#custom-css')?.getAttribute('href')
    const bodyClass = doc.body?.className
    vi.mocked(window.dispatchEvent).mockClear()
    browserWindow.setBackgroundColor.mockClear()
    browserWindow.setVibrancy.mockClear()

    browserWindow.handlers.get('focus')?.()

    expect(window.dispatchEvent).not.toHaveBeenCalled()
    expect(browserWindow.setBackgroundColor).toHaveBeenCalledWith('#00000000')
    expect(browserWindow.setVibrancy).toHaveBeenCalledWith('under-window')
    expect(doc.querySelector('#custom-css')?.getAttribute('href')).toBe(href)
    expect(doc.body?.className).toBe(bodyClass)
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
