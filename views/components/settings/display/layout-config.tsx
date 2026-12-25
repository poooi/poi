import { Intent } from '@blueprintjs/core'
import { compact } from 'lodash'
import React from 'react'
import { useTranslation } from 'react-i18next'
import { styled } from 'styled-components'
import { Section } from 'views/components/settings/components/section'
import { OptionTiles, SettingRow } from 'views/components/settings/components/setting-row'
import { useConfig } from 'views/components/settings/components/use-config'
import { toggleModal } from 'views/env-parts/modal'

import { settingEntryAnchor } from '../schema-types'
import {
  DISPLAY_ENTRY,
  GAME_POSITION_OPTIONS,
  TAB_LAYOUT_OPTIONS,
  WINDOW_MODE_OPTIONS,
} from './schema'

const SVG = {
  horizontal: (
    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16">
      <path d="M1 2v12h14V2zm9 11H2V3h8z" fill="currentColor" />
    </svg>
  ),
  vertical: (
    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16">
      <path d="M1 2v12h14V2zm13 7H2V3h12z" fill="currentColor" />
    </svg>
  ),
  separate: (
    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16">
      <path fill="currentColor" d="M3 2v10h12V2H3zm11 9H4V5h10v5z" />
      <path fill="currentColor" d="M2 13V5H1v9h13v-1h-3z" />
    </svg>
  ),
  panel: (
    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16">
      <path fill="none" stroke="currentColor" d="M.5 1.5h15v13H.5zM9.5 2v12V2z" />
    </svg>
  ),
  singleTab: (
    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16">
      <path fill="currentColor" d="M1 1v12h14V1H1zm1 3h12v8H2V4z" />
    </svg>
  ),
  doubleTabHorizontal: (
    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16">
      <path fill="currentColor" d="M1 1v12h14V1H1zm1 3h4.999v8H2V4zm12 8H8.999V4H14v8z" />
    </svg>
  ),
  doubleTabVertical: (
    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16">
      <path d="M1 2v12h14V2H1zm13 11H2v-3h12v3zm0-5H2V5h12v3z" id="iconBg" fill="currentColor" />
    </svg>
  ),
}

interface IconProps {
  $invertX?: boolean
  $invertY?: boolean
  children?: React.ReactNode
}

const Icon = styled.span<IconProps>`
  height: 16px;
  line-height: 16px;
  min-width: 16px;
  display: flex;
  transform: ${(props) =>
    compact([props.$invertX && 'scaleX(-1)', props.$invertY && 'scaleY(-1)']).join(' ')};
`

export const LayoutConfig = () => {
  const { t } = useTranslation('setting')
  const layout = useConfig('poi.layout.mode', 'horizontal')
  const reversed = useConfig('poi.layout.reverse', false)
  const isolateGameWindow = useConfig('poi.layout.isolate', false)
  const overlayPanel = useConfig('poi.layout.overlay', false)

  const createConfirmModal = (callback: () => void) => {
    const title = t('Apply changes')
    const content = t('Game page will be refreshed')
    toggleModal(title, content, [
      { name: t('others:Confirm'), func: callback, intent: Intent.WARNING },
    ])
  }

  const setLayout = (newLayout: string, rev: boolean) => {
    if (isolateGameWindow) setIsolateGameWindow(false)
    if (overlayPanel) setOverlayPanel(false)
    config.set('poi.layout.mode', newLayout)
    config.set('poi.layout.reverse', rev)
  }

  const handleSetLayout = (newLayout: string, rev: boolean) => {
    if (isolateGameWindow) {
      createConfirmModal(() => setLayout(newLayout, rev))
    } else {
      setLayout(newLayout, rev)
    }
  }

  const setIsolateGameWindow = (flag: boolean) => {
    config.set('poi.layout.isolate', flag)
  }

  const setOverlayPanel = (flag: boolean) => {
    config.set('poi.layout.overlay', flag)
  }

  const handleSetIsolateGameWindow = () => {
    if (!isolateGameWindow) {
      createConfirmModal(() => {
        if (overlayPanel) setLayout('horizontal', false)
        setIsolateGameWindow(true)
      })
    }
  }

  const handleSetOverlayPanel = () => {
    if (isolateGameWindow) {
      createConfirmModal(() => {
        setLayout('horizontal', false)
        setOverlayPanel(true)
      })
      return
    }
    setOverlayPanel(true)
  }

  const handleSetDocked = () => {
    if (isolateGameWindow) {
      createConfirmModal(() => {
        setIsolateGameWindow(false)
        setOverlayPanel(false)
      })
      return
    }
    setOverlayPanel(false)
  }

  const docked = !overlayPanel && !isolateGameWindow
  const position = (mode: string, rev: boolean) => docked && layout === mode && reversed === rev

  return (
    <Section title={t('Layout')}>
      <SettingRow
        id={settingEntryAnchor(DISPLAY_ENTRY.gamePosition)}
        label={t('Game position')}
        stacked
      >
        <OptionTiles
          options={[
            {
              key: 'left',
              label: t(GAME_POSITION_OPTIONS.left),
              icon: <Icon>{SVG.horizontal}</Icon>,
              active: position('horizontal', false),
              onClick: () => handleSetLayout('horizontal', false),
            },
            {
              key: 'top',
              label: t(GAME_POSITION_OPTIONS.top),
              icon: <Icon>{SVG.vertical}</Icon>,
              active: position('vertical', false),
              onClick: () => handleSetLayout('vertical', false),
            },
            {
              key: 'bottom',
              label: t(GAME_POSITION_OPTIONS.bottom),
              icon: <Icon $invertY>{SVG.vertical}</Icon>,
              active: position('vertical', true),
              onClick: () => handleSetLayout('vertical', true),
            },
            {
              key: 'right',
              label: t(GAME_POSITION_OPTIONS.right),
              icon: <Icon $invertX>{SVG.horizontal}</Icon>,
              active: position('horizontal', true),
              onClick: () => handleSetLayout('horizontal', true),
            },
          ]}
        />
      </SettingRow>

      <SettingRow
        id={settingEntryAnchor(DISPLAY_ENTRY.windowMode)}
        label={t('Window mode')}
        description={t('Game page will be refreshed when switching to or from a separate window')}
        stacked
      >
        <OptionTiles
          options={[
            {
              key: 'docked',
              label: t(WINDOW_MODE_OPTIONS.docked),
              icon: <Icon>{SVG.horizontal}</Icon>,
              active: docked,
              onClick: handleSetDocked,
            },
            {
              key: 'separate',
              label: t(WINDOW_MODE_OPTIONS.separate),
              icon: <Icon>{SVG.separate}</Icon>,
              active: isolateGameWindow,
              onClick: handleSetIsolateGameWindow,
            },
            {
              key: 'overlay',
              label: t(WINDOW_MODE_OPTIONS.overlay),
              icon: <Icon>{SVG.panel}</Icon>,
              active: overlayPanel && !isolateGameWindow,
              onClick: handleSetOverlayPanel,
            },
          ]}
        />
      </SettingRow>
    </Section>
  )
}

/** Single or split tab area; lives in the Panels section of the Display tab. */
export const TabAreaRow = () => {
  const { t } = useTranslation('setting')
  const enableDoubleTabbed = useConfig('poi.tabarea.double', false)
  const verticalDoubleTabbed = useConfig('poi.tabarea.vertical', false)

  const handleSetDoubleTabbed = (doubleTabbed: boolean, vertical?: boolean) => {
    config.set('poi.tabarea.double', doubleTabbed)
    if (doubleTabbed && vertical !== undefined) {
      config.set('poi.tabarea.vertical', vertical)
    }
  }

  return (
    <SettingRow id={settingEntryAnchor(DISPLAY_ENTRY.tabArea)} label={t('Tab area')} stacked>
      <OptionTiles
        options={[
          {
            key: 'single',
            label: t(TAB_LAYOUT_OPTIONS.single),
            icon: <Icon $invertX>{SVG.singleTab}</Icon>,
            active: !enableDoubleTabbed,
            onClick: () => handleSetDoubleTabbed(false),
          },
          {
            key: 'side-by-side',
            label: t(TAB_LAYOUT_OPTIONS['side-by-side']),
            icon: <Icon>{SVG.doubleTabHorizontal}</Icon>,
            active: enableDoubleTabbed && !verticalDoubleTabbed,
            onClick: () => handleSetDoubleTabbed(true, false),
          },
          {
            key: 'stacked',
            label: t(TAB_LAYOUT_OPTIONS.stacked),
            icon: <Icon $invertY>{SVG.doubleTabVertical}</Icon>,
            active: enableDoubleTabbed && verticalDoubleTabbed,
            onClick: () => handleSetDoubleTabbed(true, true),
          },
        ]}
      />
    </SettingRow>
  )
}
