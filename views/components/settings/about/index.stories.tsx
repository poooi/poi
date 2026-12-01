import type { Meta, StoryObj } from '@storybook/react-vite'

import React from 'react'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import { styled } from 'styled-components'
import i18next from 'views/env-parts/i18next'

import { emitUpdaterEvent } from '../../../../.storybook/shims/electron-remote'
import creditsManifest from './__tests__/__fixtures__/credits-manifest.sample.json'
import { About } from './index'

const Frame = styled.div`
  width: 820px;
`

const originalFetch = globalThis.fetch

const fetchStub: typeof fetch = async (input) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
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
 * The credits manifest is the only live request this page makes on mount.
 * Install the stub before `About` renders, and restore the real fetch when the
 * story unmounts.
 */
const AboutWithStubbedCredits = () => {
  // The contributors load starts from an IntersectionObserver callback, so this
  // effect runs before the first request.
  React.useEffect(() => {
    globalThis.fetch = fetchStub
    return () => {
      globalThis.fetch = originalFetch
    }
  }, [])
  return <About />
}

const meta = {
  component: About,
  parameters: {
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

    emitUpdaterEvent('update-downloaded')
    await waitFor(() =>
      expect(canvasElement.querySelector('.update-progress')?.textContent).toContain(
        i18next.t('setting:Quit app and install updates'),
      ),
    )

    await userEvent.click(canvas.getByRole('button', { name: i18next.t('setting:Monitor off') }))
    await waitFor(() => expect(canvasElement.querySelectorAll('.metric-row')).toHaveLength(2))
    expect(canvas.getByText('Renderer')).toBeVisible()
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
