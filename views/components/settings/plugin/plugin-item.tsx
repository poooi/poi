import {
  Button,
  Classes,
  Collapse,
  Intent,
  Menu,
  MenuDivider,
  MenuItem,
  Popover,
  Spinner,
  Switch,
  Tag,
} from '@blueprintjs/core'
import { shell } from 'electron'
import React, { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { styled } from 'styled-components'
import { Markdown as ReactMarkdown } from 'views/components/etc/markdown'
import pluginManager, { type Plugin } from 'views/services/plugin-manager'
import { getPluginDisplayIcon, getPluginDisplayText } from 'views/services/plugin-manager/display'
import { getPluginExports } from 'views/services/plugin-manager/runtime'

import { SwitchRow } from '../components/setting-row'
import { pluginRowAnchor } from '../navigation'
import { Highlight } from './highlight'
import { canUpdatePlugin } from './plugin-filter'
import { PluginSettingWrapper } from './plugin-setting-wrapper'

/** One plugin in a group card; rows are split by the same hairline as setting rows. */
export const PluginRowFrame = styled.div`
  & + & {
    border-top: 1px solid rgb(128 128 128 / 0.2);
  }
`

export const PluginRowHeader = styled.div`
  display: grid;
  grid-template-areas: 'icon text action controls';
  grid-template-columns: 28px minmax(0, 1fr) auto auto;
  gap: 6px 10px;
  align-items: center;

  > :nth-child(1) {
    grid-area: icon;
  }

  > :nth-child(2) {
    grid-area: text;
  }

  > .plugin-row-action {
    grid-area: action;
  }

  > .plugin-control {
    grid-area: controls;
  }

  /* in a narrow panel a row's update or fix button takes a line under the name, so the name and
     its status tag keep the width */
  @container settings-page (max-width: 479px) {
    grid-template-areas:
      'icon text controls'
      '. action action';
    grid-template-columns: 28px minmax(0, 1fr) auto;

    > .plugin-row-action {
      justify-self: start;
    }
  }
`

export const PluginIcon = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 6px;
  background: rgb(128 128 128 / 0.15);
  font-size: 14px;
`

/** The name block is the expand toggle, so the whole left side of a row opens its details. */
const NameToggle = styled.button`
  display: block;
  min-width: 0;
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  text-align: start;
  cursor: pointer;

  &:focus-visible {
    outline: 2px solid var(--bp-focus-color, #4c90f0);
    outline-offset: 2px;
    border-radius: 2px;
  }
`

export const PluginText = styled.div`
  min-width: 0;
`

export const PluginTitle = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 2px 6px;
  align-items: center;
  min-width: 0;
`

export const PluginName = styled.span`
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  min-width: 0;
`

const PluginVersion = styled.span.attrs({ className: Classes.TEXT_MUTED })`
  flex: none;
  font-size: 11px;
`

export const PluginSubline = styled.div.attrs({ className: Classes.TEXT_MUTED })`
  overflow: hidden;
  margin-top: 1px;
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
`

export const PluginActions = styled.div`
  display: flex;
  gap: 6px;
  align-items: center;

  .bp6-control.bp6-switch {
    margin: 0;
  }
`

const Details = styled.div`
  padding: 4px 0 4px 38px;

  /* a narrow panel cannot spare the icon column's indent */
  @container settings-page (max-width: 479px) {
    padding-inline-start: 0;
  }
`

/** What the plugin is: its description and who made it, as quiet text above its settings. */
const About = styled.div.attrs({ className: Classes.TEXT_MUTED })`
  font-size: 12px;
  line-height: 1.5;

  p {
    margin: 0 0 2px;
  }
`

const AboutMeta = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 2px 12px;
`

/** poi's switches for this plugin, set off from the description by a hairline. */
const HostOptions = styled.div`
  margin-top: 6px;
  border-top: 1px solid rgb(128 128 128 / 0.2);
`

/** The plugin's own settings page, captioned so it reads as the plugin's rather than poi's. */
const PluginOwnSettings = styled.div`
  margin-top: 6px;
  padding-top: 8px;
  border-top: 1px solid rgb(128 128 128 / 0.2);
`

const OwnSettingsCaption = styled.div.attrs({ className: Classes.TEXT_MUTED })`
  margin-bottom: 6px;
  font-size: 12px;
  font-weight: 600;
`

const npmPage = (packageName: string) =>
  `https://www.npmjs.com/package/${packageName.split('/').map(encodeURIComponent).join('/')}`

interface Props {
  plugin: Plugin
  /** the filter box's text, highlighted in the name */
  query?: string
  npmWorking?: boolean
  onUpdate?: () => void
  onEnable?: () => void
  onRemove?: () => void
  onReload?: () => void
}

/** An installed plugin: status, its one fix or update action, an enable switch and a menu. */
export const PluginItem = ({
  plugin,
  query = '',
  npmWorking,
  onUpdate,
  onEnable,
  onRemove,
  onReload,
}: Props) => {
  const { t } = useTranslation('setting')
  const detailsId = useId()
  const [open, setOpen] = useState(false)

  const { reactClass, settingsClass } = getPluginExports(plugin)
  const hasBackgroundOption = !plugin.multiWindow && !!plugin.windowURL
  const hasHostOptions = !!reactClass || !!plugin.switchPluginPath || hasBackgroundOption

  const status = pluginManager.getStatusOfPlugin(plugin)
  const busy = npmWorking || !!plugin.operation
  const incompatible = plugin.state === 'incompatible'
  const name = getPluginDisplayText(plugin)

  let statusTag: React.ReactNode = null
  if (plugin.state === 'broken') {
    statusTag = (
      <Tag minimal intent={Intent.DANGER} icon="error">
        {t('plugin-status-broken')}
      </Tag>
    )
  } else if (incompatible) {
    statusTag = (
      <Tag minimal intent={Intent.WARNING} icon="warning-sign">
        {t('plugin-status-incompatible')}
      </Tag>
    )
  } else if (status === pluginManager.NEEDUPDATE) {
    statusTag = (
      <Tag minimal intent={Intent.WARNING} icon="warning-sign">
        {t('plugin-status-needs-update')}
      </Tag>
    )
  } else if (status === pluginManager.DISABLED) {
    statusTag = <Tag minimal>{t('plugin-status-disabled')}</Tag>
  }

  // Reload ends by enabling the plugin and saving that, so only offer it where the plugin is
  // already meant to run: never past an off, below-minimum or incompatible switch.
  const canReload =
    !incompatible && (status === pluginManager.VALID || status === pluginManager.BROKEN)

  let action: React.ReactNode = null
  if (plugin.operation === 'updating') {
    action = (
      <Tag minimal intent={Intent.PRIMARY} icon={<Spinner size={12} />}>
        {t('Updating')}
      </Tag>
    )
  } else if (plugin.operation === 'uninstalling') {
    action = (
      <Tag minimal intent={Intent.DANGER} icon={<Spinner size={12} />}>
        {t('plugin-removing')}
      </Tag>
    )
  } else if (canUpdatePlugin(plugin)) {
    action = (
      <Button
        size="small"
        variant="outlined"
        intent={incompatible ? Intent.WARNING : Intent.PRIMARY}
        icon="cloud-download"
        disabled={npmWorking}
        onClick={onUpdate}
        className="plugin-update"
      >
        {incompatible ? t('Install') : t('Update')}
        <span className="plugin-action-version"> {plugin.latestVersion}</span>
      </Button>
    )
  } else if (canReload && status === pluginManager.BROKEN) {
    action = (
      <Button
        size="small"
        variant="outlined"
        intent={Intent.DANGER}
        icon="refresh"
        disabled={npmWorking}
        onClick={onReload}
        className="plugin-reload"
      >
        {t('Reload')}
      </Button>
    )
  }

  const canToggle = status === pluginManager.VALID || status === pluginManager.DISABLED

  const menu = (
    <Menu>
      <MenuItem
        icon={open ? 'chevron-up' : 'cog'}
        text={t(open ? 'plugin-hide-details' : 'plugin-show-details')}
        onClick={() => setOpen((v) => !v)}
      />
      {canReload && (
        <MenuItem icon="refresh" text={t('Reload')} disabled={busy} onClick={onReload} />
      )}
      <MenuDivider />
      {plugin.link && (
        <MenuItem
          icon="share"
          text={t('plugin-homepage')}
          onClick={() => void shell.openExternal(plugin.link)}
        />
      )}
      {!plugin.linkedPlugin && (
        <MenuItem
          icon="box"
          text={t('plugin-view-on-npm')}
          onClick={() => void shell.openExternal(npmPage(plugin.packageName))}
        />
      )}
      <MenuDivider />
      <MenuItem
        icon="trash"
        intent={Intent.DANGER}
        text={t('plugin-remove-ellipsis')}
        disabled={busy}
        onClick={onRemove}
      />
    </Menu>
  )

  const description =
    typeof plugin.description === 'string' ? (
      <ReactMarkdown options={{ linkTarget: '_blank' }} source={plugin.description} />
    ) : (
      plugin.description
    )

  const details = (
    <>
      <About className="plugin-description">
        {description}
        <AboutMeta>
          {plugin.author && (
            <span>
              {t('plugin-author')}{' '}
              {plugin.link ? (
                <a href={plugin.link} target="_blank" rel="noreferrer">
                  {plugin.author}
                </a>
              ) : (
                plugin.author
              )}
            </span>
          )}
          <span>{plugin.packageName}</span>
        </AboutMeta>
      </About>
      {hasHostOptions && (
        <HostOptions>
          {!!reactClass && (
            <SwitchRow
              label={t('Open plugin in new window')}
              configName={`poi.plugin.windowmode.${plugin.id}`}
              defaultValue={!!plugin.windowMode}
            />
          )}
          {!!plugin.switchPluginPath && (
            <SwitchRow
              label={t('Enable auto switch')}
              configName={`poi.autoswitch.${plugin.id}`}
              defaultValue
            />
          )}
          {hasBackgroundOption && (
            <SwitchRow
              label={t('Keep plugin process running in background (re-enable to apply changes)')}
              configName={`poi.plugin.background.${plugin.id}`}
              defaultValue={!plugin.realClose}
            />
          )}
        </HostOptions>
      )}
      {!!settingsClass && (
        <PluginOwnSettings className="plugin-setting">
          <OwnSettingsCaption>{t('plugin-own-settings', { name })}</OwnSettingsCaption>
          <PluginSettingWrapper plugin={plugin} key={plugin.timestamp ?? 0} />
        </PluginOwnSettings>
      )}
    </>
  )

  return (
    <PluginRowFrame
      id={pluginRowAnchor(plugin.packageName)}
      className="plugin-item"
      data-plugin-id={plugin.id}
    >
      <PluginRowHeader>
        <PluginIcon aria-hidden>{getPluginDisplayIcon(plugin)}</PluginIcon>
        <NameToggle
          type="button"
          aria-expanded={open}
          aria-controls={detailsId}
          onClick={() => setOpen((v) => !v)}
          className="plugin-name-toggle"
        >
          <PluginTitle>
            <PluginName className="plugin-name">
              <Highlight text={name} query={query} />
            </PluginName>
            <PluginVersion className="plugin-version">{plugin.version}</PluginVersion>
            {plugin.linkedPlugin && (
              <Tag minimal intent={Intent.PRIMARY} icon="link">
                {t('Linked')}
              </Tag>
            )}
            {statusTag}
          </PluginTitle>
          <PluginSubline>
            {plugin.state === 'broken' && plugin.loadError ? (
              plugin.loadError
            ) : (
              <Highlight text={plugin.author ?? ''} query={query} />
            )}
          </PluginSubline>
        </NameToggle>
        {action && <div className="plugin-row-action">{action}</div>}
        <PluginActions className="plugin-control">
          <Switch
            aria-label={t('plugin-enabled-label', { name })}
            checked={status === pluginManager.VALID}
            disabled={busy || !canToggle}
            onChange={onEnable}
            className="plugin-enable"
          />
          <Popover content={menu} placement="bottom-end">
            <Button
              variant="minimal"
              size="small"
              icon="more"
              aria-label={t('plugin-more-actions', { name })}
              className="plugin-menu"
            />
          </Popover>
        </PluginActions>
      </PluginRowHeader>
      <Collapse isOpen={open} keepChildrenMounted>
        <Details id={detailsId} className="plugin-detail">
          {details}
        </Details>
      </Collapse>
    </PluginRowFrame>
  )
}
