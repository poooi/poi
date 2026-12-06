import type { RootState } from 'views/redux/reducer-factory'
import type { Plugin } from 'views/services/plugin-manager'

import { ContextMenu, Icon, Menu, MenuDivider, MenuItem } from '@blueprintjs/core'
import React, { type FC } from 'react'
import { useTranslation } from 'react-i18next'
import { useSelector } from 'react-redux'
import { styled } from 'styled-components'
import { config } from 'views/env'
import { getPluginDisplayIcon, getPluginDisplayName } from 'views/services/plugin-manager/display'
import { getPluginLauncher } from 'views/services/plugin-manager/runtime'

interface Props {
  plugin: Plugin
  onClick: () => void
  id?: string
  handlePluginPin: (plugin: Plugin) => void
}

type Mode = 'legacy-window' | 'window' | 'tab'

const StatusIndicator = styled.div`
  display: flex;
  gap: 4px;
  opacity: 0.6;
`

const PluginMenuItem = styled(MenuItem)`
  align-items: center;
  position: relative;
  padding: 8px;
  height: 100%;
  display: flex;
  flex-direction: column;
  justify-content: center;

  ${StatusIndicator} {
    position: absolute;
    top: 7px;
    right: 15px;
  }

  .bp6-menu-item-icon {
    margin-right: 0;
    height: auto;
  }

  .bp6-text-overflow-ellipsis {
    margin-right: 0;
    height: auto;
    line-height: 1.4;
    flex-grow: 0;
    margin-top: 7px;
  }

  /* stylelint-disable-next-line selector-class-pattern */
  [class*='fa-'].svg-inline--fa {
    font-size: 200%;
    margin: 0;
  }
`

const PluginDropdownMenuItem: FC<Props> = ({ plugin, onClick, id, handlePluginPin }) => {
  const { t } = useTranslation('setting')
  const pluginConfig = useSelector((state: RootState) => state.config?.poi?.plugin)
  const isFavorite = pluginConfig?.favorite?.[plugin.id]
  const pinConfig = pluginConfig?.pin?.[plugin.id]
  const mode: Mode = getPluginLauncher(plugin)
    ? 'legacy-window'
    : (pluginConfig?.windowmode?.[plugin.id] ?? plugin.windowMode)
      ? 'window'
      : 'tab'

  const contextMenu = (
    <Menu>
      <MenuDivider title={getPluginDisplayName(plugin)} />
      <MenuItem
        icon={isFavorite ? 'star' : 'star-empty'}
        text={isFavorite ? t('Unfavorite') : t('Favorite')}
        onClick={(e) => {
          e.preventDefault()
          config.set(`poi.plugin.favorite.${plugin.id}`, !isFavorite)
        }}
      />
      {mode !== 'legacy-window' && (
        <MenuItem
          icon={mode === 'window' ? 'applications' : 'widget-footer'}
          text={mode === 'window' ? t('Open in tab') : t('Open in window')}
          onClick={(e) => {
            e.preventDefault()
            if (mode === 'window') {
              config.set(`poi.plugin.windowmode.${plugin.id}`, false)
            } else {
              config.set(`poi.plugin.windowmode.${plugin.id}`, true)
            }
          }}
        />
      )}
      {mode === 'window' && (
        <MenuItem
          icon={pinConfig ? 'pin' : 'unpin'}
          text={pinConfig ? t('Unpin') : t('Pin')}
          onClick={(e) => {
            e.preventDefault()
            if (mode !== 'window') return
            handlePluginPin(plugin)
          }}
        />
      )}
    </Menu>
  )

  return (
    <ContextMenu content={contextMenu}>
      <PluginMenuItem
        onClick={onClick}
        id={id}
        icon={getPluginDisplayIcon(plugin)}
        text={plugin.name}
        key={plugin.id}
        labelElement={
          <StatusIndicator>
            {isFavorite && <Icon icon="star" />}
            {mode === 'window' && pinConfig && <Icon icon="pin" />}
            {mode === 'legacy-window' && <Icon icon="open-application" />}
            {mode === 'window' && <Icon icon="applications" />}
          </StatusIndicator>
        }
      />
    </ContextMenu>
  )
}

export default PluginDropdownMenuItem
