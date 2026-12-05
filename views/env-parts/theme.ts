import type { BrowserWindow } from 'electron'
import type { ConfigStringPath, ConfigValue } from 'lib/config'

import * as remote from '@electron/remote'
import themes from 'assets/data/theme.json'
import classNames from 'classnames'
import { accessSync, ensureFileSync } from 'fs-extra'
import { join } from 'path'

import { fileUrl } from '../utils/tools'
import { config } from './config'

declare global {
  interface Window {
    /** @deprecated Use `config.set('poi.appearance.theme', theme)` instead */
    applyTheme: (theme: string) => void
    /** @deprecated Read from `config.get('poi.appearance.theme')` and check if it is a dark theme instead */
    isDarkTheme: boolean
  }
}

const EXROOT = `${remote.getGlobal('EXROOT')}`

require.extensions['.css'] = (m: NodeModule, name: string) => {
  accessSync(name)
  const link = document.createElement('link')
  link.setAttribute('rel', 'stylesheet')
  link.setAttribute('href', fileUrl(name))
  document.head.appendChild(link)
}

window.applyTheme = (theme: string) => config.set('poi.appearance.theme', theme)
config.setDefault('poi.appearance.theme', 'darklykai')

export function loadStyle(
  doc: Document = window.document,
  currentWindow: BrowserWindow = remote.getCurrentWindow(),
  isMainWindow = true,
): void {
  const customCSSPath = join(EXROOT, 'hack', 'custom.css')
  ensureFileSync(customCSSPath)
  const customCSS = doc.createElement('link')
  customCSS.setAttribute('rel', 'stylesheet')
  customCSS.setAttribute('id', 'custom-css')
  customCSS.setAttribute('href', fileUrl(customCSSPath))

  const FACSSPath = require.resolve('@fortawesome/fontawesome-svg-core/styles.css')
  const FACSS = doc.createElement('link')
  FACSS.setAttribute('rel', 'stylesheet')
  FACSS.setAttribute('id', 'fontawesome')
  FACSS.setAttribute('href', fileUrl(FACSSPath))

  const glass = doc.createElement('div')
  glass.id = 'bg-overlay'
  glass.style.position = 'fixed'
  glass.style.top = '-15px'
  glass.style.left = '-15px'
  glass.style.height = 'calc(100vh + 30px)'
  glass.style.width = 'calc(100vw + 30px)'
  glass.style.zIndex = '-1'
  glass.style.backgroundRepeat = 'no-repeat'
  glass.style.backgroundPosition = 'center center'
  glass.style.backgroundSize = 'cover'
  glass.style.backgroundColor = 'var(--poi-background-color)'
  glass.style.color = '#000'
  glass.style.display = 'none'

  const div = doc.createElement('div')
  div.id = 'custom-bg'
  div.style.position = 'fixed'
  div.style.top = '-15px'
  div.style.left = '-15px'
  div.style.height = 'calc(100vh + 30px)'
  div.style.width = 'calc(100vw + 30px)'
  div.style.zIndex = '-2'
  div.style.backgroundRepeat = 'no-repeat'
  div.style.backgroundPosition = 'center center'
  div.style.backgroundSize = 'cover'
  div.style.backgroundColor = '#000'
  div.style.display = 'none'

  const reloadCustomCss = () => {
    if (!doc.querySelector('#custom-css')) {
      return
    }
    doc.querySelector('#custom-css')!.setAttribute('href', `file://${EXROOT}/hack/custom.css`)
  }

  let pendingClassName: string | undefined
  let pendingFilter: string | null | undefined
  let bodyReadyListenerAdded = false

  const flushBodyAppearance = () => {
    if (!doc.body) {
      return
    }
    if (pendingClassName !== undefined) {
      doc.body.className = pendingClassName
      pendingClassName = undefined
    }
    if (pendingFilter !== undefined) {
      doc.body.style.filter = pendingFilter ?? ''
      pendingFilter = undefined
    }
  }

  const ensureBodyReadyListener = () => {
    if (bodyReadyListenerAdded) {
      return
    }
    bodyReadyListenerAdded = true
    doc.addEventListener('DOMContentLoaded', flushBodyAppearance, { once: true })
  }

  const setBodyClassName = (className: string) => {
    try {
      if (doc.body) {
        doc.body.className = className
        pendingClassName = undefined
      } else {
        pendingClassName = className
        ensureBodyReadyListener()
      }
    } catch (_e) {
      // Window may have been closed between the retry and execution
    }
  }

  const setBodyFilter = (value: string | null) => {
    try {
      if (doc.body) {
        doc.body.style.filter = value ?? ''
        pendingFilter = undefined
      } else {
        pendingFilter = value
        ensureBodyReadyListener()
      }
    } catch (_e) {
      // Window may have been closed between the retry and execution
    }
  }

  const setFilter = (type: string | null | undefined) => {
    if (type === 'null' || type == null) {
      setBodyFilter(null)
    } else {
      setBodyFilter(`url(${fileUrl(join(ROOT, 'assets', 'svg', 'ui', 'filter.svg'))}#${type})`)
    }
  }

  const setRef = (el: Element, url: string) => {
    if (el.getAttribute('href') !== url) {
      el.setAttribute('href', url)
    }
  }

  const blueprintVibrantCSSPath = require.resolve('assets/css/blueprint-vibrant.css')

  const updateBlueprintVibrantTokens = (isVibrant?: boolean | number) => {
    const linkId = 'blueprint-vibrant-css'
    let linkEl = doc.querySelector(`#${linkId}`) as HTMLLinkElement | null

    if (!isVibrant) {
      linkEl?.remove()
      return
    }

    if (!linkEl) {
      linkEl = doc.createElement('link')
      linkEl.id = linkId
      linkEl.rel = 'stylesheet'
      linkEl.href = fileUrl(blueprintVibrantCSSPath)
      doc.head.appendChild(linkEl)
    }
  }

  const loadTheme = (theme = 'dark', isVibrant?: boolean | number) => {
    theme = themes.includes(theme) ? theme : 'dark'
    isVibrant = typeof isVibrant === 'boolean' ? isVibrant : config.get('poi.appearance.vibrant', 0)
    const isDark = theme === 'dark'
    window.isDarkTheme = isDark
    setFilter(config.get('poi.appearance.colorblindFilter'))
    setBodyClassName(
      classNames('bp6-focus-disabled', {
        'bp6-dark': isDark,
        darwin: process.platform === 'darwin',
      }),
    )
    const bootstrapEl = doc.querySelector('#bootstrap-css')
    if (bootstrapEl) {
      setRef(
        bootstrapEl,
        fileUrl(
          require.resolve(
            `poi-asset-themes/dist/bootstrap/${isDark ? 'darklykai' : 'cosmo'}-vibrant.css`,
          ),
        ),
      )
    }
    const blueprintEl = doc.querySelector('#blueprint-css')
    if (blueprintEl) {
      setRef(blueprintEl, fileUrl(require.resolve(`@blueprintjs/core/lib/css/blueprint.css`)))
    }
    const blueprintIconEl = doc.querySelector('#blueprint-icon-css')
    if (blueprintIconEl) {
      setRef(
        blueprintIconEl,
        fileUrl(require.resolve('@blueprintjs/icons/lib/css/blueprint-icons.css')),
      )
    }
    const normalizeEl = doc.querySelector('#normalize-css')
    if (normalizeEl) {
      setRef(normalizeEl, fileUrl(require.resolve('normalize.css/normalize.css')))
    }
    updateBlueprintVibrantTokens(isVibrant)
    reloadCustomCss()
  }

  // Native window appearance is separate from the document theme. A real focus
  // transition re-asserts the released native setters for every appearance
  // mode; only mode 0 skips the document theme reload and synthesized resize.
  const applyNativeVibrancy = (value: number) => {
    if ('darwin' === process.platform) {
      currentWindow.setBackgroundColor(value === 1 ? '#00000000' : '#000000')
      currentWindow.setVibrancy('under-window')
    } else if ('win32' === process.platform) {
      if (currentWindow.isVisible()) {
        currentWindow.setBackgroundColor(value === 1 ? '#00000000' : '#000000')
        currentWindow.setBackgroundMaterial?.(value === 1 ? 'acrylic' : 'none')
      }
    }
  }

  const applyDocumentVibrancy = (value: number) => {
    const theme = config.get('poi.appearance.theme', 'dark')
    window.dispatchEvent(new Event('resize'))
    if (themes.includes(theme ?? '')) {
      loadTheme(theme ?? undefined, !!value)
    } else {
      config.set('poi.appearance.theme', 'dark')
    }
  }

  const setVibrancy = (value: number) => {
    applyNativeVibrancy(value)
    applyDocumentVibrancy(value)
  }

  setVibrancy(config.get('poi.appearance.vibrant', 0))

  currentWindow.on('focus', () => {
    try {
      const vibrant = config.get('poi.appearance.vibrant', 0)
      applyNativeVibrancy(vibrant)
      // Default appearance keeps the native reassertion but skips the released
      // document work: a synthesized resize and a theme/custom CSS reload.
      // Every other mode keeps the full released focus behavior.
      if (vibrant !== 0) {
        applyDocumentVibrancy(vibrant)
      }
    } catch (_e) {
      // Window may have been closed
    }
  })

  const themeChangeHandler = <P extends ConfigStringPath>(configPath: P, value: ConfigValue<P>) => {
    if (configPath === 'poi.appearance.theme') {
      loadTheme(typeof value === 'string' ? value : undefined)
    }
    if (configPath === 'poi.appearance.vibrant') {
      if (typeof value === 'number') {
        setVibrancy(value)
        toggleBackground(value)
      }
    }
    if (configPath === 'poi.appearance.background') {
      setBackground(typeof value === 'string' ? value : null)
    }
    if (configPath === 'poi.appearance.colorblindFilter') {
      setFilter(typeof value === 'string' ? value : null)
    }
  }

  config.addListener('config.set', themeChangeHandler)
  currentWindow.on('closed', () => {
    config.removeListener('config.set', themeChangeHandler)
  })

  const setBackground = (p: string | null) => {
    if (p) {
      div.style.backgroundImage = `url(${CSS.escape(fileUrl(p))})`
    } else {
      div.style.backgroundImage = ''
    }
  }

  const toggleBackground = (value: number) => {
    if (value === 2) {
      div.style.filter = 'blur(30px) saturate(50%)'
      div.style.display = 'block'
      glass.style.display = 'block'
    } else {
      div.style.filter = ''
      div.style.display = 'none'
      glass.style.display = 'none'
    }
  }

  let styleNodesAttached = false
  const attachStyleNodes = () => {
    if (styleNodesAttached) return
    if (!doc.body) {
      doc.addEventListener('DOMContentLoaded', attachStyleNodes, { once: true })
      return
    }
    styleNodesAttached = true
    try {
      doc.body.appendChild(customCSS)
      doc.head.appendChild(FACSS)
      doc.body.appendChild(div)
      doc.body.appendChild(glass)
      setBackground(config.get('poi.appearance.background') ?? null)
      toggleBackground(config.get('poi.appearance.vibrant', 0))
    } catch (_e) {
      // Window may have been closed
    }
  }

  // The main document loads this module while still parsing, and a standalone
  // window can call loadStyle after it is already interactive. Attach to the
  // body as soon as it exists instead of depending on a webContents event that
  // may already have fired.
  attachStyleNodes()

  void isMainWindow
}

loadStyle()
