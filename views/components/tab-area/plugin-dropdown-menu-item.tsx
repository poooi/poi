import type { RootState } from 'views/redux/reducer-factory'
import type { Plugin } from 'views/services/plugin-manager'

import { ContextMenu, Icon, Menu, MenuDivider, MenuItem } from '@blueprintjs/core'
import classNames from 'classnames'
import React, { type FC } from 'react'
import { useTranslation } from 'react-i18next'
import { useSelector } from 'react-redux'
import { styled } from 'styled-components'
import { config } from 'views/env'
import { getPluginDisplayIcon, getPluginDisplayName } from 'views/services/plugin-manager/display'
import { getPluginLauncher } from 'views/services/plugin-manager/runtime'

import { usePluginRearrange } from './plugin-rearrange-context'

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

const DragHandle = styled.span`
  position: absolute;
  top: 7px;
  left: 9px;
  opacity: 0.6;
  cursor: grab;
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

  &.plugin-rearranging {
    /* global.css, and the poi-asset-themes bootstrap themes with !important, set
       -webkit-user-drag: none on every <a>. That beats the browser's own [draggable=true] rule,
       so without this override a real mouse drag never starts. */
    -webkit-user-drag: element !important;

    &,
    * {
      cursor: grab;
    }

    outline: 1px dashed rgb(128 128 128 / 0.4);
    outline-offset: -2px;
  }

  &.plugin-dragging {
    opacity: 0.4;
  }
`

const PluginDropdownMenuItem: FC<Props> = ({ plugin, onClick, id, handlePluginPin }) => {
  const { t } = useTranslation('setting')
  const pluginConfig = useSelector((state: RootState) => state.config?.poi?.plugin)
  const rearrange = usePluginRearrange()
  const rearranging = rearrange?.rearranging ?? false
  const pinConfig = pluginConfig?.pin?.[plugin.id]
  const mode: Mode = getPluginLauncher(plugin)
    ? 'legacy-window'
    : (pluginConfig?.windowmode?.[plugin.id] ?? plugin.windowMode)
      ? 'window'
      : 'tab'

  const contextMenu = (
    <Menu>
      <MenuDivider title={getPluginDisplayName(plugin)} />
      {rearrange && (
        <MenuItem
          icon={rearranging ? 'tick' : 'move'}
          text={rearranging ? t('Stop rearranging') : t('Rearrange')}
          onClick={(e) => {
            e.preventDefault()
            rearrange.toggle()
          }}
        />
      )}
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
        // While rearranging, a click must not launch the plugin the user is trying to move.
        onClick={rearranging ? undefined : onClick}
        className={classNames({
          'plugin-rearranging': rearranging,
          'plugin-dragging': rearranging && rearrange?.draggingId === plugin.id,
        })}
        draggable={rearranging}
        onDragStart={(e: React.DragEvent<HTMLElement>) => {
          if (!rearrange || !rearranging) return
          e.dataTransfer.effectAllowed = 'move'
          rearrange.onDragStart(plugin.id)
        }}
        onDragEnd={() => {
          if (rearranging) rearrange?.onDragEnd()
        }}
        data-plugin-id={plugin.id}
        id={id}
        icon={getPluginDisplayIcon(plugin)}
        text={plugin.name}
        key={plugin.id}
        labelElement={
          <>
            {rearranging && (
              <DragHandle className="plugin-drag-handle">
                <Icon icon="drag-handle-vertical" />
              </DragHandle>
            )}
            <StatusIndicator>
              {mode === 'window' && pinConfig && <Icon icon="pin" />}
              {mode === 'legacy-window' && <Icon icon="open-application" />}
              {mode === 'window' && <Icon icon="applications" />}
            </StatusIndicator>
          </>
        }
      />
    </ContextMenu>
  )
}

export default PluginDropdownMenuItem
