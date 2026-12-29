import type { McpStatus } from 'lib/mcp-bridge-contract'

import { Button, InputGroup, Intent, Tag } from '@blueprintjs/core'
import { ipcRenderer } from 'electron'
import { MCP_GET_STATUS_CHANNEL, MCP_STATUS_CHANNEL } from 'lib/mcp-bridge-contract'
import { generateMcpToken } from 'lib/mcp-token'
import React, { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { styled } from 'styled-components'
import { IntegerConfig } from 'views/components/settings/components/integer'
import { Section } from 'views/components/settings/components/section'
import { SettingRow, SwitchRow } from 'views/components/settings/components/setting-row'
import { useConfig } from 'views/components/settings/components/use-config'
import { toggleModal } from 'views/env-parts/modal'
import { writeClipboardText } from 'views/services/clipboard'

import { settingEntryAnchor } from '../schema-types'
import { ADVANCED_ENTRY } from './schema'

const DEFAULT_PORT = 17251

const isMcpStatus = (value: unknown): value is McpStatus =>
  typeof value === 'object' &&
  value !== null &&
  'state' in value &&
  ['stopped', 'starting', 'running', 'error'].includes(String(value.state))

/** The server's state, as the main process reports it. */
const useMcpStatus = (): McpStatus => {
  const [status, setStatus] = useState<McpStatus>({ state: 'stopped' })

  useEffect(() => {
    let active = true
    const onStatus = (_event: unknown, next: unknown) => {
      if (isMcpStatus(next)) setStatus(next)
    }
    ipcRenderer.on(MCP_STATUS_CHANNEL, onStatus)
    // The handler is registered with the deferred main services, so an early ask may fail.
    ipcRenderer
      .invoke(MCP_GET_STATUS_CHANNEL)
      .then((next: unknown) => {
        if (active && isMcpStatus(next)) setStatus(next)
      })
      .catch(() => undefined)
    return () => {
      active = false
      ipcRenderer.removeListener(MCP_STATUS_CHANNEL, onStatus)
    }
  }, [])

  return status
}

const TokenInput = styled(InputGroup)`
  flex: 1;
  min-width: 12em;

  input {
    font-family: monospace;
  }
`

const StatusTag = ({ status }: { status: McpStatus }) => {
  const { t } = useTranslation('setting')
  switch (status.state) {
    case 'running':
      return (
        <Tag minimal intent={Intent.SUCCESS}>
          {t('mcp-status-running')}
        </Tag>
      )
    case 'starting':
      return <Tag minimal>{t('mcp-status-starting')}</Tag>
    case 'error':
      return (
        <Tag minimal intent={Intent.DANGER}>
          {t('mcp-status-error')}
        </Tag>
      )
    default:
      return <Tag minimal>{t('mcp-status-stopped')}</Tag>
  }
}

const statusDescription = (status: McpStatus): string | undefined => {
  switch (status.state) {
    case 'running':
      return status.url
    case 'error':
      return status.message
    default:
      return undefined
  }
}

/** Configuration an MCP client needs to connect, in the common `mcpServers` shape. */
export const buildMcpClientConfig = (port: number, token: string): string =>
  JSON.stringify(
    {
      mcpServers: {
        poi: {
          type: 'http',
          url: `http://127.0.0.1:${port}/mcp`,
          headers: { Authorization: `Bearer ${token}` },
        },
      },
    },
    null,
    2,
  )

/** poi's local MCP server: on/off, where it listens, its token, and what clients may do. */
export const McpConfig = () => {
  const { t } = useTranslation('setting')
  const enabled = useConfig('poi.mcp.enabled', false)
  const port = useConfig('poi.mcp.port', DEFAULT_PORT)
  const token = useConfig('poi.mcp.token', '')
  const status = useMcpStatus()
  const [showToken, setShowToken] = useState(false)

  const copy = (text: string, title: string) => {
    writeClipboardText(text)
      .then(() => window.toast(t('Copied'), { type: 'success', title }))
      .catch(() => window.toast(t('Copy failed'), { type: 'danger', title }))
  }

  const regenerateToken = () => {
    toggleModal(t('Regenerate token'), t('confirm-regenerate-mcp-token'), [
      {
        name: t('others:Confirm'),
        func: () => config.set('poi.mcp.token', generateMcpToken()),
        intent: Intent.WARNING,
      },
    ])
  }

  return (
    <Section title={t('MCP server')}>
      <SwitchRow
        id={settingEntryAnchor(ADVANCED_ENTRY.mcpEnabled)}
        label={t('Enable MCP server')}
        description={t('mcp-server-description')}
        configName="poi.mcp.enabled"
      />
      {enabled && (
        <>
          <SettingRow label={t('Status')} description={statusDescription(status)} indent>
            <StatusTag status={status} />
          </SettingRow>
          <SettingRow id={settingEntryAnchor(ADVANCED_ENTRY.mcpPort)} label={t('Port')} indent>
            <IntegerConfig
              clampValueOnBlur
              min={1024}
              max={65535}
              configName="poi.mcp.port"
              defaultValue={DEFAULT_PORT}
            />
          </SettingRow>
          <SettingRow
            id={settingEntryAnchor(ADVANCED_ENTRY.mcpToken)}
            label={t('Access token')}
            description={t('mcp-token-description')}
            indent
            stacked
          >
            <TokenInput
              readOnly
              aria-label={t('Access token')}
              type={showToken ? 'text' : 'password'}
              value={token}
              rightElement={
                <Button
                  variant="minimal"
                  icon={showToken ? 'eye-off' : 'eye-open'}
                  aria-label={showToken ? t('Hide token') : t('Show token')}
                  onClick={() => setShowToken(!showToken)}
                />
              }
            />
            <Button
              variant="outlined"
              icon="duplicate"
              disabled={!token}
              onClick={() => copy(token, t('Access token'))}
            >
              {t('Copy')}
            </Button>
            <Button variant="outlined" intent={Intent.WARNING} onClick={regenerateToken}>
              {t('Regenerate token')}…
            </Button>
          </SettingRow>
          <SettingRow
            id={settingEntryAnchor(ADVANCED_ENTRY.mcpClientConfig)}
            label={t('Client configuration')}
            description={t('mcp-client-config-description')}
            indent
          >
            <Button
              variant="outlined"
              icon="clipboard"
              disabled={!token}
              onClick={() => copy(buildMcpClientConfig(port, token), t('Client configuration'))}
            >
              {t('Copy')}
            </Button>
          </SettingRow>
        </>
      )}
      <SettingRow description={t('mcp-allow-description')}>{null}</SettingRow>
      <SwitchRow
        id={settingEntryAnchor(ADVANCED_ENTRY.mcpAllowScreenshot)}
        label={t('Allow screenshots')}
        configName="poi.mcp.allow.screenshot"
        indent
      />
      <SwitchRow
        id={settingEntryAnchor(ADVANCED_ENTRY.mcpAllowNavigation)}
        label={t('Allow switching tabs and panels')}
        configName="poi.mcp.allow.navigation"
        indent
      />
      <SwitchRow
        id={settingEntryAnchor(ADVANCED_ENTRY.mcpAllowConfig)}
        label={t('Allow reading and changing settings')}
        configName="poi.mcp.allow.config"
        indent
      />
      <SwitchRow
        id={settingEntryAnchor(ADVANCED_ENTRY.mcpAllowAppControl)}
        label={t('Allow app control')}
        description={t('mcp-allow-app-control-description')}
        configName="poi.mcp.allow.appControl"
        indent
      />
      <SwitchRow
        id={settingEntryAnchor(ADVANCED_ENTRY.mcpAllowNotifications)}
        label={t('Forward notifications')}
        configName="poi.mcp.allow.notifications"
        indent
      />
      <SwitchRow
        id={settingEntryAnchor(ADVANCED_ENTRY.mcpAllowPluginData)}
        label={t('Allow reading plugin data')}
        description={t('mcp-allow-plugin-data-description')}
        configName="poi.mcp.allow.pluginData"
        indent
      />
    </Section>
  )
}
