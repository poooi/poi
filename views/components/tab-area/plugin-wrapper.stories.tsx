import type { Meta, StoryObj } from '@storybook/react-vite'

import React from 'react'
import { expect, userEvent, within } from 'storybook/test'
import { styled } from 'styled-components'
import i18next from 'views/env-parts/i18next'

import { createMockPlugin } from '../../../.storybook/fixtures/builders'
import { PluginWrap } from './plugin-wrapper'
import { PluginAppTabpane } from './styles'

const Frame = styled.div`
  height: 320px;
  width: 480px;
`

const WorkingPlugin = () => (
  <div className="working-plugin">
    <h2>Fleet Viewer</h2>
    <p>Plugin content rendered inside the shared tab container.</p>
    <button type="button">Refresh fleet</button>
  </div>
)

// A plugin can throw during render; the wrapper must show its fallback instead
// of leaving the whole tab area blank.
const BrokenPlugin = () => {
  throw new Error('storybook plugin boom')
}

const workingPlugin = createMockPlugin({
  author: 'poi team',
  displayName: 'Fleet Viewer',
  id: 'working-plugin',
  name: 'Fleet Viewer',
  packageName: 'poi-plugin-fleet-viewer',
  reactClass: WorkingPlugin,
})

const brokenPlugin = createMockPlugin({
  author: 'poi team',
  displayName: 'Broken Plugin',
  id: 'broken-plugin',
  name: 'Broken Plugin',
  packageName: 'poi-plugin-broken',
  reactClass: BrokenPlugin,
})

const meta = {
  parameters: {
    layout: 'centered',
  },
  title: 'Chrome/TabArea/PluginWrapper',
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

export const PluginContent = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    expect(canvas.getByText('Fleet Viewer')).toBeVisible()
    expect(canvas.getByRole('button', { name: 'Refresh fleet' })).toBeVisible()
    expect(canvasElement.querySelector('#working-plugin')).toBeInstanceOf(HTMLElement)
  },
  render: () => (
    <Frame>
      <PluginWrap plugin={workingPlugin} container={PluginAppTabpane} />
    </Frame>
  ),
} satisfies Story

export const ErrorFallback = {
  parameters: {
    a11y: {
      // The fallback's stack trace TextArea has no associated label in
      // production markup (axe label). Left as-is so the real error UI is
      // covered.
      test: 'todo',
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    expect(
      canvas.getByText(i18next.t('others:PluginErrTitle', { name: brokenPlugin.name })),
    ).toBeVisible()
    expect(canvas.getByText(i18next.t('others:PluginErrorMsg'))).toBeVisible()

    const stackTrace = canvas.getByRole('textbox')
    expect(stackTrace).toBeInstanceOf(HTMLTextAreaElement)
    if (!(stackTrace instanceof HTMLTextAreaElement)) throw new Error('stack trace not rendered')
    expect(stackTrace.value).toContain('storybook plugin boom')

    // Copying the report is browser-local through the services shim.
    await userEvent.click(
      canvas.getByRole('button', { name: i18next.t('others:Copy to clipboard') }),
    )
    expect(canvas.getByRole('textbox')).toBeVisible()
  },
  render: () => (
    <Frame>
      <PluginWrap plugin={brokenPlugin} container={PluginAppTabpane} />
    </Frame>
  ),
} satisfies Story
