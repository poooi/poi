import type { FC } from 'react'

import { Button, Callout, Card, Classes, Elevation, Icon, Intent, Tag } from '@blueprintjs/core'
import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { styled } from 'styled-components'
import { useConfig } from 'views/components/settings/components/use-config'

import type { WebviewLoadError } from './webview-error-info'

import { formatActiveProxyLabel, getWebviewErrorCauseKey } from './webview-error-info'

const OverlayBackdrop = styled.div`
  position: absolute;
  inset: 0;
  z-index: 20;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  overflow-y: auto;
  background-color: var(--poi-background-color, rgb(47 52 60));
`

const OverlayCard = styled(Card)`
  width: 100%;
  max-width: 520px;
  display: flex;
  flex-direction: column;
  gap: 12px;
`

const HeaderRow = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
`

const Title = styled.h4`
  margin: 0;
  font-size: 16px;
  font-weight: 600;
`

const CauseText = styled.p`
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
`

const DetailsList = styled.dl`
  margin: 0;
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 6px 12px;
  font-size: 12px;
  line-height: 1.4;
  padding: 10px 12px;
  border-radius: 4px;
  border: 1px solid rgb(128 128 128 / 0.25);

  dt {
    font-weight: 600;
    white-space: nowrap;
  }

  dd {
    margin: 0;
    word-break: break-all;
  }
`

const MonoValue = styled.span`
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 12px;
  padding: 1px 5px;
  border-radius: 3px;
  background-color: rgb(128 128 128 / 0.16);
`

const ActionRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 4px;
`

const BannerContainer = styled.div`
  position: absolute;
  top: 12px;
  left: 12px;
  right: 12px;
  z-index: 15;
`

const BannerContent = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
`

const BannerText = styled.div`
  flex: 1 1 240px;
  min-width: 0;
  font-size: 13px;
  line-height: 1.4;
`

const BannerActions = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
`

export interface WebviewRecoveryOverlayProps {
  error: WebviewLoadError
  onRetry: () => void
  onClearCacheAndReload: () => Promise<void> | void
  onOpenNetworkSettings: () => void
}

export const WebviewRecoveryOverlay: FC<WebviewRecoveryOverlayProps> = ({
  error,
  onRetry,
  onClearCacheAndReload,
  onOpenNetworkSettings,
}) => {
  const { t } = useTranslation('setting')
  const [clearingCache, setClearingCache] = useState(false)

  const proxyUse = useConfig('proxy.use', 'none')
  const allowDirectFallback = useConfig('proxy.allowDirectFallback', false)
  const httpHost = useConfig('proxy.http.host', '127.0.0.1')
  const httpPort = useConfig('proxy.http.port', 8118)
  const socks5Host = useConfig('proxy.socks5.host', '127.0.0.1')
  const socks5Port = useConfig('proxy.socks5.port', 1080)

  const causeKey = getWebviewErrorCauseKey(error.errorCode)
  const activeProxy = formatActiveProxyLabel(
    {
      use: proxyUse,
      allowDirectFallback,
      httpHost,
      httpPort,
      socks5Host,
      socks5Port,
    },
    t,
  )

  const handleClearCache = async () => {
    setClearingCache(true)
    try {
      await onClearCacheAndReload()
    } finally {
      setClearingCache(false)
    }
  }

  return (
    <OverlayBackdrop role="alertdialog" aria-label={t('webview-recovery-title')}>
      <OverlayCard elevation={Elevation.TWO}>
        <HeaderRow>
          <Icon icon="offline" intent={Intent.DANGER} size={20} />
          <Title>{t('webview-recovery-title')}</Title>
          <Tag minimal intent={Intent.DANGER}>
            {error.errorCode}
          </Tag>
        </HeaderRow>

        <CauseText>{t(causeKey)}</CauseText>

        <DetailsList>
          <dt className={Classes.TEXT_MUTED}>{t('webview-recovery-error')}</dt>
          <dd>
            <MonoValue>
              {error.errorCode}
              {error.errorDescription ? ` (${error.errorDescription})` : ''}
            </MonoValue>
          </dd>

          <dt className={Classes.TEXT_MUTED}>{t('webview-recovery-url')}</dt>
          <dd>
            <MonoValue>{error.validatedURL || '—'}</MonoValue>
          </dd>

          <dt className={Classes.TEXT_MUTED}>{t('webview-recovery-proxy')}</dt>
          <dd>
            <MonoValue>{activeProxy}</MonoValue>
          </dd>
        </DetailsList>

        <ActionRow>
          <Button intent={Intent.PRIMARY} icon="refresh" onClick={onRetry} disabled={clearingCache}>
            {t('webview-recovery-retry')}
          </Button>
          <Button
            intent={Intent.WARNING}
            variant="outlined"
            icon="trash"
            loading={clearingCache}
            disabled={clearingCache}
            onClick={() => void handleClearCache()}
          >
            {t('webview-recovery-clear-cache')}
          </Button>
          <Button variant="outlined" icon="cog" onClick={onOpenNetworkSettings}>
            {t('webview-recovery-open-network-settings')}
          </Button>
        </ActionRow>
      </OverlayCard>
    </OverlayBackdrop>
  )
}

export interface DmmRegionBlockBannerProps {
  onOpenNetworkSettings: () => void
  onDismiss: () => void
}

export const DmmRegionBlockBanner: FC<DmmRegionBlockBannerProps> = ({
  onOpenNetworkSettings,
  onDismiss,
}) => {
  const { t } = useTranslation('setting')

  return (
    <BannerContainer role="alert" data-testid="dmm-region-block-banner">
      <Callout intent={Intent.WARNING} title={t('dmm-region-block-title')}>
        <BannerContent>
          <BannerText>{t('dmm-region-block-description')}</BannerText>
          <BannerActions>
            <Button intent={Intent.WARNING} variant="outlined" onClick={onOpenNetworkSettings}>
              {t('webview-recovery-open-network-settings')}
            </Button>
            <Button variant="minimal" icon="cross" aria-label={t('Dismiss')} onClick={onDismiss} />
          </BannerActions>
        </BannerContent>
      </Callout>
    </BannerContainer>
  )
}
