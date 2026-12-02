import type { Meta, StoryObj } from '@storybook/react-vite'

import React from 'react'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import { styled } from 'styled-components'
import { getStore } from 'views/create-store'
import i18next from 'views/env-parts/i18next'

import { emitUpdaterEvent } from '../../../../.storybook/shims/electron-remote'
import { storyUpdateResponse } from '../../../../.storybook/shims/update-network'
import creditsManifest from './__tests__/__fixtures__/credits-manifest.sample.json'
import { AppMetrics } from './app-metrics'
import { About } from './index'
import { Update } from './update'
import { DownloadProgress } from './update/download-progress'

const Frame = styled.div`
  width: 820px;
`

const fetchStub: typeof fetch = async (input) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
  // FCD/WCTF mount-time refreshes are not part of the About preview; answer
  // them the same way the shared story fixture does so they do not warn.
  const updateResponse = storyUpdateResponse(url)
  if (updateResponse) return updateResponse
  if (url.endsWith('/api/credits/manifest.json')) {
    return new Response(JSON.stringify(creditsManifest), {
      headers: { 'Content-Type': 'application/json' },
      status: 200,
    })
  }
  // Update checks and data downloads are out of scope for the About preview.
  return new Response(null, { status: 503 })
}

/**
 * Install the fetch stub before child effects run (credits, update checks and
 * database metadata all fetch on mount), then restore the real fetch when the
 * story unmounts.
 */
const StoryFetchStub = ({ children }: { children: React.ReactNode }) => {
  React.useLayoutEffect(() => {
    const previousFetch = globalThis.fetch
    globalThis.fetch = fetchStub
    return () => {
      globalThis.fetch = previousFetch
    }
  }, [])
  return <>{children}</>
}

const AboutWithStubbedCredits = () => (
  <StoryFetchStub>
    <About />
  </StoryFetchStub>
)

const meta = {
  component: About,
  parameters: {
    a11y: {
      // Production version info renders a logo without alt text, and the
      // OpenCollective/thanks-to images are remote decoration (axe image-alt).
      // Legacy markup, left as-is.
      test: 'todo',
    },
    layout: 'centered',
  },
  title: 'Settings/About',
} satisfies Meta<typeof About>

export default meta

type Story = StoryObj<typeof meta>

export const VersionCreditsUpdatesAndMetrics = {
  parameters: {
    a11y: {
      // Production version info renders a logo without alt text, and the
      // OpenCollective/thanks-to images are remote decoration (axe image-alt).
      // Legacy markup, left as-is.
      test: 'todo',
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    expect(canvas.getByText(/12\.0\.1-storybook/)).toBeVisible()
    expect(canvas.getByText(process.versions.electron)).toBeVisible()
    expect(canvas.getByText(process.versions.chrome)).toBeVisible()
    expect(canvas.getByText(process.versions.node)).toBeVisible()
    expect(canvas.getByText('React.js')).toBeVisible()

    await waitFor(() => expect(canvasElement.querySelectorAll('.contributor-item')).toHaveLength(4))
    expect(canvas.getByTitle('fixture-alpha')).toBeVisible()

    emitUpdaterEvent('download-progress', {
      bytesPerSecond: 2048,
      percent: 42,
      total: 10 * 1048576,
      transferred: 4 * 1048576,
    })
    await waitFor(() =>
      expect(canvasElement.querySelector('.update-progress')).toBeInstanceOf(HTMLElement),
    )
    const progress = canvasElement.querySelector('.update-progress')
    expect(progress?.textContent).toContain('2 KB/s, 4 / 10 MB')
    expect(canvas.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '42')

    emitUpdaterEvent('update-downloaded')
    await waitFor(() =>
      expect(canvasElement.querySelector('.update-progress')?.textContent).toContain(
        i18next.t('setting:Quit app and install updates'),
      ),
    )

    await userEvent.click(canvas.getByRole('button', { name: i18next.t('setting:Monitor off') }))
    await waitFor(() => expect(canvasElement.querySelectorAll('.metric-row')).toHaveLength(2))
    expect(canvasElement.querySelector('.metric-row')?.textContent).toContain('poi')
    expect(canvas.getByText('Renderer')).toBeVisible()
    expect(canvas.getByText('182')).toBeVisible()
    expect(canvas.getByText('86')).toBeVisible()
    expect(canvas.getByText(i18next.t('setting:TOTAL'))).toBeVisible()

    await userEvent.click(canvas.getByRole('button', { name: i18next.t('setting:Monitor on') }))
    await waitFor(() => expect(canvasElement.querySelectorAll('.metric-row')).toHaveLength(0))
  },
  render: () => (
    <Frame>
      <AboutWithStubbedCredits />
    </Frame>
  ),
} satisfies Story

/**
 * The comprehensive About page state: version, update, GPU, metrics, credits
 * and thanks-to sections all stay mounted.
 */
export const FullAboutPage = {
  ...VersionCreditsUpdatesAndMetrics,
} satisfies Story

export const DownloadProgressActive = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    emitUpdaterEvent('download-progress', {
      bytesPerSecond: 1536,
      percent: 45,
      total: 20 * 1048576,
      transferred: 9 * 1048576,
    })

    await waitFor(() =>
      expect(canvas.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '45'),
    )
    expect(canvas.getByText('2 KB/s, 9 / 20 MB')).toBeVisible()
    expect(canvas.queryByText(i18next.t('setting:Quit app and install updates'))).toBeNull()
  },
  render: () => (
    <Frame>
      <DownloadProgress />
    </Frame>
  ),
} satisfies Story

export const DownloadProgressReadyToInstall = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    emitUpdaterEvent('download-progress', {
      bytesPerSecond: 0,
      percent: 100,
      total: 20 * 1048576,
      transferred: 20 * 1048576,
    })
    await waitFor(() =>
      expect(canvas.getByText(i18next.t('setting:Deploying, please wait'))).toBeVisible(),
    )

    emitUpdaterEvent('update-downloaded')
    await waitFor(() =>
      expect(canvas.getByText(i18next.t('setting:Quit app and install updates'))).toBeVisible(),
    )
    const progress = canvas.getByRole('progressbar')
    expect(progress).toHaveAttribute('aria-valuenow', '100')
    expect(progress.className).toContain('bp6-intent-success')
  },
  render: () => (
    <Frame>
      <DownloadProgress />
    </Frame>
  ),
} satisfies Story

export const AppMetricsTable = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    await userEvent.click(canvas.getByRole('button', { name: i18next.t('setting:Monitor off') }))
    await waitFor(() => expect(canvasElement.querySelectorAll('.metric-row')).toHaveLength(2))

    expect(canvas.getByText('poi')).toBeVisible()
    expect(canvas.getByText('Renderer')).toBeVisible()
    expect(canvas.getByText('182')).toBeVisible()
    expect(canvas.getByText('86')).toBeVisible()
    expect(canvas.getByText(i18next.t('setting:TOTAL'))).toBeVisible()
    expect(canvas.getByRole('button', { name: i18next.t('setting:Monitor on') })).toBeVisible()

    // Leave the table visible for the final canvas; the comprehensive story
    // covers stopping the monitor again.
  },
  render: () => (
    <Frame>
      <AppMetrics />
    </Frame>
  ),
} satisfies Story

export const FcdAndWctfUpdatePanel = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const updateButtons = canvas.getAllByRole('button', {
      name: i18next.t('setting:Update'),
    })

    expect(updateButtons).toHaveLength(2)
    await waitFor(() => {
      for (const button of updateButtons) expect(button).toBeEnabled()
    })
    expect(canvas.getByText(i18next.t('setting:Unknown'))).toBeVisible()
    expect(canvas.getByText('0.0.0')).toBeVisible()
    expect(canvas.getByText(i18next.t('setting:poi internal data'))).toBeVisible()
    expect(canvas.getByText(i18next.t('setting:Who Calls The Fleet Database'))).toBeVisible()

    const beta = canvas.getByRole('checkbox', {
      name: i18next.t('setting:Check update of beta version'),
    })
    expect(beta).not.toBeChecked()
    await userEvent.click(beta)
    await waitFor(() => expect(getStore('config.poi.update.beta')).toBe(true))

    await userEvent.click(updateButtons[0])
    await waitFor(() => expect(updateButtons[0]).toBeEnabled())
    await userEvent.click(updateButtons[1])
    await waitFor(() => expect(updateButtons[1]).toBeEnabled())
  },
  render: () => (
    <Frame>
      <StoryFetchStub>
        <Update />
      </StoryFetchStub>
    </Frame>
  ),
} satisfies Story
