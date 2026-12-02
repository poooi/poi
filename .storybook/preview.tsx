import './shims/globals'

import type { Decorator, Preview } from '@storybook/react-vite'

import '@blueprintjs/core/lib/css/blueprint.css'
import '@blueprintjs/icons/lib/css/blueprint-icons.css'
import '@fortawesome/fontawesome-svg-core/styles.css'
import 'normalize.css/normalize.css'
import type { RootState } from 'views/redux/reducer-factory'

import { BlueprintProvider, Popover } from '@blueprintjs/core'
import lightBootstrapUrl from 'poi-asset-themes/dist/bootstrap/cosmo-vibrant.css?url'
import darkBootstrapUrl from 'poi-asset-themes/dist/bootstrap/darklykai-vibrant.css?url'
import React, { useEffect, useMemo } from 'react'
import { I18nextProvider } from 'react-i18next'
import { Provider } from 'react-redux'
import { ThemeProvider } from 'styled-components'
import 'views/polyfills/react-fontawesome'
import { WindowEnv } from 'views/components/etc/window-env'
import { config } from 'views/env'
import i18next from 'views/env-parts/i18next'
import { darkTheme, lightTheme } from 'views/theme'
import { POPOVER_MODIFIERS } from 'views/utils/tools'

import appCss from '../assets/css/app.css?inline'
import blueprintVibrantUrl from '../assets/css/blueprint-vibrant.css?url'
import globalCss from '../assets/css/global.css?inline'
import { setStoryLanguage } from './shims/views-i18next'
import { createStoryStore } from './store-utils'

Popover.defaultProps.modifiers = POPOVER_MODIFIERS

const STORY_OVERRIDE_CSS = `
  body.sb-show-main {
    overflow: auto;
  }

  body.poi-vibrant {
    background-image:
      radial-gradient(circle at 15% 20%, rgb(60 130 190 / 0.55), transparent 45%),
      radial-gradient(circle at 80% 15%, rgb(190 90 150 / 0.45), transparent 40%),
      linear-gradient(140deg, #0f1720 0%, #1c2d3f 50%, #0d141c 100%);
    background-attachment: fixed;
  }

  .poi-story-canvas {
    /* Opaque theme surface, matching the app window behind panels. Without
       it axe composites translucent tag backgrounds over white before the
       bootstrap theme link loads and reports false colour-contrast failures. */
    background: var(--bp-surface-background-color-default-rest);
    padding: 24px;
  }
`

const styleElement = document.createElement('style')
styleElement.dataset.poiStorybook = 'true'
styleElement.textContent = [appCss, globalCss, STORY_OVERRIDE_CSS].join('\n')
document.head.appendChild(styleElement)

const getLink = (id: string, rel: string): HTMLLinkElement => {
  const existing = document.getElementById(id)
  if (existing instanceof HTMLLinkElement) return existing
  const link = document.createElement('link')
  link.id = id
  link.rel = rel
  document.head.appendChild(link)
  return link
}

const bootstrapLink = getLink('bootstrap-css', 'stylesheet')
const vibrantLink = getLink('blueprint-vibrant-css', 'stylesheet')
const applyTheme = (theme: string, vibrant: string) => {
  const isDark = theme !== 'light'
  const isVibrant = vibrant === 'on'

  document.body.classList.toggle('bp6-dark', isDark)
  document.body.classList.toggle('bp6-focus-disabled', true)
  document.body.classList.toggle('poi-vibrant', isVibrant)
  window.isDarkTheme = isDark

  const nextBootstrap = isDark ? darkBootstrapUrl : lightBootstrapUrl
  if (bootstrapLink.href !== new URL(nextBootstrap, document.baseURI).href) {
    bootstrapLink.href = nextBootstrap
  }

  if (isVibrant) {
    vibrantLink.href = blueprintVibrantUrl
  } else {
    vibrantLink.removeAttribute('href')
  }
}

// Production installs this in `views/env-parts/theme.ts`; settings stories need
// the theme selector to write through to config just like the real app.
window.applyTheme = (theme: string) => config.set('poi.appearance.theme', theme)

const initialGlobals = {
  iconSet: 'reconstructed',
  locale: 'en-US',
  theme: 'dark',
  vibrant: 'off',
}

// Apply the default theme before the first story renders. Blueprint falls back to
// its light tokens until the body class lands, and axe can otherwise scan that
// intermediate state (low-contrast tags) before the per-story theme effect runs.
applyTheme(initialGlobals.theme, initialGlobals.vibrant)

const applyIconSet = (iconSet: string) => {
  config.set(
    'poi.appearance.equipmentIcons',
    iconSet === 'game' ? 'game' : iconSet === 'classic' ? 'classic' : 'reconstructed',
  )
  config.set(
    'poi.appearance.resourceIcons',
    iconSet === 'game' ? 'game' : iconSet === 'classic' ? 'classic' : 'reconstructed',
  )
}

type StoryPortState = Partial<RootState> | (() => Partial<RootState>)

interface StoryFrameProps {
  Story: React.ComponentType
  portState?: StoryPortState
  theme: string
  vibrant: string
  locale: string
  iconSet: string
}

const StoryFrame = ({ Story, portState, theme, vibrant, locale, iconSet }: StoryFrameProps) => {
  // A factory lets timing-sensitive fixtures build their deadlines when the
  // story opens instead of when its module is first evaluated. Resolve it once
  // per mount so re-renders keep the same store and reopening re-anchors it.
  const resolvedPortState = useMemo(
    () => (typeof portState === 'function' ? portState() : portState),
    [portState],
  )
  const store = useMemo(() => createStoryStore(resolvedPortState), [resolvedPortState])

  useEffect(() => {
    applyTheme(theme, vibrant)
  }, [theme, vibrant])

  useEffect(() => {
    setStoryLanguage(locale)
  }, [locale])

  useEffect(() => {
    applyIconSet(iconSet)
  }, [iconSet])

  return (
    <I18nextProvider i18n={i18next}>
      <Provider store={store}>
        <WindowEnv.Provider value={{ mountPoint: document.body, window }}>
          <BlueprintProvider portalContainer={document.body}>
            <ThemeProvider theme={theme === 'light' ? lightTheme : darkTheme}>
              <div className="poi-story-canvas">
                <Story />
              </div>
            </ThemeProvider>
          </BlueprintProvider>
        </WindowEnv.Provider>
      </Provider>
    </I18nextProvider>
  )
}

const withPoiProviders: Decorator = (Story, context) => {
  const portState: StoryPortState | undefined = context.parameters.portState
  const theme = String(context.globals.theme ?? 'dark')
  const vibrant = String(context.globals.vibrant ?? 'off')
  const locale = String(context.globals.locale ?? 'en-US')
  const iconSet = String(context.globals.iconSet ?? 'reconstructed')

  return (
    <StoryFrame
      key={context.id}
      Story={Story}
      portState={portState}
      theme={theme}
      vibrant={vibrant}
      locale={locale}
      iconSet={iconSet}
    />
  )
}

const preview: Preview = {
  decorators: [withPoiProviders],
  globalTypes: {
    theme: {
      description: 'poi dark / light theme',
      toolbar: {
        icon: 'contrast',
        items: [
          { title: 'Dark', value: 'dark' },
          { title: 'Light', value: 'light' },
        ],
        title: 'Theme',
      },
    },
    vibrant: {
      description: 'Transparent acrylic background',
      toolbar: {
        icon: 'photo',
        items: [
          { title: 'Off', value: 'off' },
          { title: 'On', value: 'on' },
        ],
        title: 'Vibrant',
      },
    },
    locale: {
      description: 'i18n locale',
      toolbar: {
        icon: 'globe',
        items: [
          { title: '简体中文', value: 'zh-CN' },
          { title: '正體中文', value: 'zh-TW' },
          { title: '日本語', value: 'ja-JP' },
          { title: 'English', value: 'en-US' },
          { title: '한국어', value: 'ko-KR' },
        ],
        title: 'Locale',
      },
    },
    iconSet: {
      description: 'Equipment and resource icon set',
      toolbar: {
        icon: 'grid',
        items: [
          { title: 'Classic', value: 'classic' },
          { title: 'Reconstructed', value: 'reconstructed' },
          { title: 'Game', value: 'game' },
        ],
        title: 'Icons',
      },
    },
  },
  initialGlobals,
  parameters: {
    a11y: {
      test: 'error',
    },
    options: {
      storySort: {
        order: ['Foundation', 'Main', 'Ship', 'Chrome', 'Settings'],
      },
    },
  },
  tags: ['autodocs'],
}

export default preview
