import type { FC } from 'react'

import { Button, Callout, Classes, Intent, Tag } from '@blueprintjs/core'
import * as remote from '@electron/remote'
import React, { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { styled } from 'styled-components'
import { SettingRow } from 'views/components/settings/components/setting-row'
import { useConfig } from 'views/components/settings/components/use-config'
import { writeClipboardText } from 'views/services/clipboard'

import type { TargetDiagnosticResult } from './diagnostics'

import { settingEntryAnchor } from '../schema-types'
import {
  DIAGNOSTIC_TARGETS,
  formatDiagnosticsReport,
  formatProxyConfigSummary,
  runTargetDiagnostic,
} from './diagnostics'
import { NETWORK_ENTRY } from './schema'

const DiagnosticResultsList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 8px;
  width: 100%;
`

const DiagnosticSummaryBar = styled.div`
  font-size: 12px;
  line-height: 1.4;
`

const TargetCard = styled.div`
  border: 1px solid rgb(128 128 128 / 0.25);
  border-radius: 4px;
  padding: 8px 10px;
  display: flex;
  flex-direction: column;
  gap: 6px;
`

const TargetHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
`

const TargetTitleGroup = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
`

const TargetName = styled.span`
  font-weight: 600;
`

const TargetMeta = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
  font-size: 12px;
  line-height: 1.4;
`

const TargetUrl = styled.div`
  font-size: 11px;
  word-break: break-all;
`

const MonoValue = styled.span`
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 12px;
  padding: 1px 5px;
  border-radius: 3px;
  background-color: rgb(128 128 128 / 0.16);
`

const TargetErrorText = styled.div`
  color: var(--bp-intent-danger, #cd4246);
  font-size: 12px;
  line-height: 1.4;
  overflow-wrap: anywhere;
`

const getStatusIntent = (status: TargetDiagnosticResult['status']): Intent => {
  switch (status) {
    case 'pass':
      return Intent.SUCCESS
    case 'warn':
      return Intent.WARNING
    default:
      return Intent.DANGER
  }
}

export const ConnectionTest: FC = () => {
  const [loading, setLoading] = useState(false)
  const [results, setResults] = useState<TargetDiagnosticResult[]>([])
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle')
  const { t } = useTranslation('setting')
  const controllerRef = useRef<AbortController | undefined>(undefined)
  const mountedRef = useRef(true)

  const proxyUse = useConfig('proxy.use', 'none')
  const allowDirectFallback = useConfig('proxy.allowDirectFallback', false)
  const httpHost = useConfig('proxy.http.host', '127.0.0.1')
  const httpPort = useConfig('proxy.http.port', 8118)
  const httpUsername = useConfig('proxy.http.username', '')
  const httpPassword = useConfig('proxy.http.password', '')
  const socks5Host = useConfig('proxy.socks5.host', '127.0.0.1')
  const socks5Port = useConfig('proxy.socks5.port', 1080)
  const pacAddr = useConfig('proxy.pacAddr', '')

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      controllerRef.current?.abort()
    }
  }, [])

  const proxySummary = {
    use: proxyUse,
    allowDirectFallback,
    httpHost,
    httpPort,
    socks5Host,
    socks5Port,
    pacAddr,
  }

  const getSecrets = useCallback(
    () =>
      [httpUsername, httpPassword].filter((s): s is string => typeof s === 'string' && s !== ''),
    [httpUsername, httpPassword],
  )

  const test = useCallback(async () => {
    controllerRef.current?.abort()
    const controller = new AbortController()
    controllerRef.current = controller
    setLoading(true)
    setCopyState('idle')

    const defaultSession = remote.session?.defaultSession
    const resolveProxy =
      defaultSession && typeof defaultSession.resolveProxy === 'function'
        ? (url: string) => defaultSession.resolveProxy(url)
        : undefined
    const secrets = getSecrets()

    try {
      const targetResults = await Promise.all(
        DIAGNOSTIC_TARGETS.map((target) =>
          runTargetDiagnostic(target, {
            resolveProxy,
            signal: controller.signal,
            secrets,
          }),
        ),
      )

      if (!mountedRef.current) {
        return
      }

      setResults(targetResults)

      const allPassed = targetResults.every((r) => r.status === 'pass')
      if (allPassed) {
        window.toast(t('Your connection looks good'), {
          type: 'success',
          title: t('Connection test'),
        })
      } else {
        window.toast(t('connection-test-failure-message'), {
          type: 'error',
          title: t('Connection test'),
        })
      }
    } finally {
      if (mountedRef.current) {
        setLoading(false)
      }
    }
  }, [getSecrets, t])

  const handleCopyDiagnostics = useCallback(async () => {
    if (results.length === 0) {
      return
    }
    const report = formatDiagnosticsReport(
      {
        use: proxyUse,
        allowDirectFallback,
        httpHost,
        httpPort,
        socks5Host,
        socks5Port,
        pacAddr,
      },
      results,
      getSecrets(),
    )

    try {
      const ok = await writeClipboardText(report)
      if (!mountedRef.current) return
      setCopyState(ok ? 'copied' : 'failed')
    } catch {
      try {
        await navigator.clipboard.writeText(report)
        if (!mountedRef.current) return
        setCopyState('copied')
      } catch {
        if (!mountedRef.current) return
        setCopyState('failed')
      }
    }
  }, [
    allowDirectFallback,
    getSecrets,
    httpHost,
    httpPort,
    pacAddr,
    proxyUse,
    results,
    socks5Host,
    socks5Port,
  ])

  const getBadgeLabel = (status: TargetDiagnosticResult['status']) => {
    switch (status) {
      case 'pass':
        return t('diagnostic-status-pass')
      case 'warn':
        return t('diagnostic-status-warn')
      default:
        return t('diagnostic-status-fail')
    }
  }

  return (
    <>
      <SettingRow
        id={settingEntryAnchor(NETWORK_ENTRY.connectionTest)}
        description={t('connection-test-description')}
      >
        <Button
          intent={Intent.PRIMARY}
          variant="outlined"
          onClick={() => void test()}
          loading={loading}
          disabled={loading}
        >
          {t('Start testing')}
        </Button>
        {results.length > 0 && (
          <Button
            icon="clipboard"
            variant="outlined"
            onClick={() => void handleCopyDiagnostics()}
            disabled={loading}
          >
            {copyState === 'copied'
              ? t('Copied')
              : copyState === 'failed'
                ? t('Copy failed')
                : t('Copy diagnostics')}
          </Button>
        )}
      </SettingRow>

      {results.length > 0 && (
        <DiagnosticResultsList data-testid="connection-diagnostics-results">
          <DiagnosticSummaryBar className={Classes.TEXT_MUTED}>
            {t('diagnostic-active-proxy')}: {formatProxyConfigSummary(proxySummary)}
          </DiagnosticSummaryBar>

          {results.map((result) => (
            <TargetCard key={result.id} data-testid={`diagnostic-target-${result.id}`}>
              <TargetHeader>
                <TargetTitleGroup>
                  <Tag minimal intent={getStatusIntent(result.status)}>
                    {getBadgeLabel(result.status)}
                  </Tag>
                  <TargetName>{t(result.labelKey)}</TargetName>
                </TargetTitleGroup>
                <span className={Classes.TEXT_MUTED}>{result.latencyMs} ms</span>
              </TargetHeader>

              <TargetUrl className={Classes.TEXT_MUTED}>{result.url}</TargetUrl>

              <TargetMeta>
                <span>
                  <span className={Classes.TEXT_MUTED}>{t('diagnostic-resolved-proxy')}: </span>
                  <MonoValue>{result.proxyRoute}</MonoValue>
                </span>
                {result.httpStatus !== undefined && (
                  <span>
                    <span className={Classes.TEXT_MUTED}>{t('diagnostic-http-status')}: </span>
                    <MonoValue>HTTP {result.httpStatus}</MonoValue>
                  </span>
                )}
              </TargetMeta>

              {result.regionBlocked && (
                <Callout intent={Intent.WARNING} compact>
                  {t('diagnostic-dmm-region-warning')}
                </Callout>
              )}

              {result.errorMessage && (
                <TargetErrorText role="alert">
                  {t('diagnostic-error-detail')}: {result.errorMessage}
                </TargetErrorText>
              )}
            </TargetCard>
          ))}
        </DiagnosticResultsList>
      )}
    </>
  )
}
