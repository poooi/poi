import type { Meta, StoryObj } from '@storybook/react-vite'

import React, { useState } from 'react'
import { expect, fn, userEvent, within } from 'storybook/test'
import { styled } from 'styled-components'
import i18next from 'views/env-parts/i18next'

import { createPresetPortState } from '../../../.storybook/fixtures/presets'
import { DmmRegionBlockBanner, WebviewRecoveryOverlay } from './webview-recovery-overlay'

const GameViewport = styled.div`
  position: relative;
  width: 800px;
  height: 480px;
  border: 1px solid rgb(128 128 128 / 0.3);
  overflow: hidden;
  background: var(--poi-background-color, rgb(47 52 60));
`

const meta = {
  component: WebviewRecoveryOverlay,
  parameters: {
    layout: 'centered',
    portState: createPresetPortState({
      config: {
        proxy: {
          use: 'http',
          allowDirectFallback: false,
          http: {
            host: '127.0.0.1',
            port: 8118,
          },
        },
      },
    }),
  },
  title: 'Etc/WebviewRecoveryOverlay',
} satisfies Meta<typeof WebviewRecoveryOverlay>

export default meta

type Story = StoryObj<typeof meta>

export const ProxyConnectionFailed: Story = {
  args: {
    error: {
      errorCode: -130,
      errorDescription: 'ERR_PROXY_CONNECTION_FAILED',
      validatedURL: 'https://play.games.dmm.com/game/kancolle',
    },
    onRetry: fn(),
    onClearCacheAndReload: fn(),
    onOpenNetworkSettings: fn(),
  },
  play: async ({ args, canvasElement }) => {
    const canvas = within(canvasElement)
    expect(canvas.getByText(i18next.t('setting:webview-recovery-title'))).toBeVisible()
    expect(canvas.getByText(i18next.t('setting:webview-error-cause-130'))).toBeVisible()
    expect(canvas.getByText('https://play.games.dmm.com/game/kancolle')).toBeVisible()
    expect(canvas.getByText(/HTTP \(127\.0\.0\.1:8118/)).toBeVisible()

    await userEvent.click(
      canvas.getByRole('button', { name: i18next.t('setting:webview-recovery-retry') }),
    )
    expect(args.onRetry).toHaveBeenCalledTimes(1)

    await userEvent.click(
      canvas.getByRole('button', { name: i18next.t('setting:webview-recovery-clear-cache') }),
    )
    expect(args.onClearCacheAndReload).toHaveBeenCalledTimes(1)

    await userEvent.click(
      canvas.getByRole('button', {
        name: i18next.t('setting:webview-recovery-open-network-settings'),
      }),
    )
    expect(args.onOpenNetworkSettings).toHaveBeenCalledTimes(1)
  },
  render: (args) => (
    <GameViewport>
      <WebviewRecoveryOverlay {...args} />
    </GameViewport>
  ),
}

export const ConnectionClosed: Story = {
  args: {
    error: {
      errorCode: -100,
      errorDescription: 'ERR_CONNECTION_CLOSED',
      validatedURL: 'https://play.games.dmm.com/game/kancolle',
    },
    onRetry: fn(),
    onClearCacheAndReload: fn(),
    onOpenNetworkSettings: fn(),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    expect(canvas.getByText(i18next.t('setting:webview-error-cause-100'))).toBeVisible()
    expect(canvas.getByText('-100 (ERR_CONNECTION_CLOSED)')).toBeVisible()
  },
  render: (args) => (
    <GameViewport>
      <WebviewRecoveryOverlay {...args} />
    </GameViewport>
  ),
}

const RegionBlockDemo = ({ onOpenNetworkSettings }: { onOpenNetworkSettings: () => void }) => {
  const [dismissed, setDismissed] = useState(false)
  return (
    <GameViewport>
      {!dismissed && (
        <DmmRegionBlockBanner
          onOpenNetworkSettings={onOpenNetworkSettings}
          onDismiss={() => setDismissed(true)}
        />
      )}
    </GameViewport>
  )
}

export const RegionBlockBanner: Story = {
  args: {
    error: {
      errorCode: -130,
      errorDescription: 'ERR_PROXY_CONNECTION_FAILED',
      validatedURL: 'https://play.games.dmm.com/game/kancolle',
    },
    onRetry: fn(),
    onClearCacheAndReload: fn(),
    onOpenNetworkSettings: fn(),
  },
  play: async ({ args, canvasElement }) => {
    const canvas = within(canvasElement)
    expect(canvas.getByText(i18next.t('setting:dmm-region-block-title'))).toBeVisible()
    expect(canvas.getByText(i18next.t('setting:dmm-region-block-description'))).toBeVisible()

    await userEvent.click(
      canvas.getByRole('button', {
        name: i18next.t('setting:webview-recovery-open-network-settings'),
      }),
    )
    expect(args.onOpenNetworkSettings).toHaveBeenCalledTimes(1)

    await userEvent.click(canvas.getByRole('button', { name: i18next.t('setting:Dismiss') }))
    expect(canvas.queryByTestId('dmm-region-block-banner')).toBeNull()
  },
  render: (args) => <RegionBlockDemo onOpenNetworkSettings={args.onOpenNetworkSettings} />,
}
