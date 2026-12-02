import type { Meta, StoryObj } from '@storybook/react-vite'

import React from 'react'
import { expect, userEvent, within } from 'storybook/test'
import { styled } from 'styled-components'
import i18next from 'views/env-parts/i18next'

import {
  type ConsoleGuard,
  type ConsoleMatcher,
  captureExpectedConsole,
} from '../../../.storybook/console-guard'
import { createMockPlugin } from '../../../.storybook/fixtures/builders'
import { PluginWrap } from './plugin-wrapper'
import { PluginAppTabpane } from './styles'

const Frame = styled.div`
  height: 320px;
  width: 480px;
`

const HEALTHY_PLUGIN_NAME = 'Fleet Viewer'
const BROKEN_PLUGIN_ERROR = 'storybook plugin boom'
const REACT_BOUNDARY_PREFIX = 'The above error occurred in the <BrokenPlugin> component:'

const isExpectedPluginBoundaryDiagnostic: ConsoleMatcher = (args) => {
  const [diagnostic] = args
  if (diagnostic instanceof Error) return diagnostic.message.includes(BROKEN_PLUGIN_ERROR)
  return typeof diagnostic === 'string' && diagnostic.startsWith(REACT_BOUNDARY_PREFIX)
}

let boundaryConsoleGuard: ConsoleGuard | undefined
let boundaryWindowErrors: string[] = []
let stopBoundaryWindowCapture: (() => void) | undefined

// A plugin with real local state, so the wrapper's mount can be checked through
// an interaction rather than a static label.
const HealthyPluginContent = () => {
  const [refreshCount, setRefreshCount] = React.useState(0)
  return (
    <div className="working-plugin">
      <h2>{HEALTHY_PLUGIN_NAME}</h2>
      <p>Plugin content rendered inside the shared tab container.</p>
      <button type="button" onClick={() => setRefreshCount((count) => count + 1)}>
        Refresh fleet
      </button>
      <p>{`Refresh count: ${refreshCount}`}</p>
    </div>
  )
}

// A plugin that also ships a settings page. PluginWrap owns only the tab view;
// the settings component is mounted separately by PluginSettingWrapper.
const SettingsCapablePlugin = () => {
  const [showWarnings, setShowWarnings] = React.useState(true)
  return (
    <div className="working-plugin">
      <h2>{HEALTHY_PLUGIN_NAME}</h2>
      <p>Tab view of a plugin that also ships a settings page.</p>
      <label>
        <input
          type="checkbox"
          checked={showWarnings}
          onChange={(event) => setShowWarnings(event.target.checked)}
        />
        Show resupply warnings
      </label>
      <p>{showWarnings ? 'Warnings shown' : 'Warnings hidden'}</p>
    </div>
  )
}

const PluginSettings = () => (
  <div className="plugin-settings">
    <h2>Fleet Viewer settings</h2>
    <label>
      <input type="checkbox" defaultChecked />
      Refresh on port
    </label>
  </div>
)

// A plugin can throw during render; the wrapper must show its fallback instead
// of leaving the whole tab area blank.
const BrokenPlugin = () => {
  throw new Error('storybook plugin boom')
}

const workingPlugin = createMockPlugin({
  author: 'poi team',
  displayName: HEALTHY_PLUGIN_NAME,
  id: 'working-plugin',
  name: HEALTHY_PLUGIN_NAME,
  packageName: 'poi-plugin-fleet-viewer',
  reactClass: HealthyPluginContent,
})

const brokenPlugin = createMockPlugin({
  author: 'poi team',
  displayName: 'Broken Plugin',
  id: 'broken-plugin',
  name: 'Broken Plugin',
  packageName: 'poi-plugin-broken',
  reactClass: BrokenPlugin,
})

const pluginWithSettings = createMockPlugin({
  author: 'poi team',
  displayName: HEALTHY_PLUGIN_NAME,
  id: 'settings-plugin',
  name: HEALTHY_PLUGIN_NAME,
  packageName: 'poi-plugin-fleet-viewer',
  reactClass: SettingsCapablePlugin,
  settingsClass: PluginSettings,
})

const meta = {
  parameters: {
    layout: 'centered',
  },
  title: 'Chrome/TabArea/PluginWrapper',
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

export const HealthyPlugin = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    expect(canvas.getByText(HEALTHY_PLUGIN_NAME)).toBeVisible()
    expect(
      canvas.getByText('Plugin content rendered inside the shared tab container.'),
    ).toBeVisible()
    expect(canvas.getByText('Refresh count: 0')).toBeVisible()

    const container = canvasElement.querySelector('#working-plugin')
    expect(container).toBeInstanceOf(HTMLElement)
    expect(container?.classList.contains('poi-app-tabpane')).toBe(true)

    const refresh = canvas.getByRole('button', { name: 'Refresh fleet' })
    await userEvent.click(refresh)
    expect(canvas.getByText('Refresh count: 1')).toBeVisible()
    await userEvent.click(refresh)
    expect(canvas.getByText('Refresh count: 2')).toBeVisible()
  },
  render: () => (
    <Frame>
      <PluginWrap plugin={workingPlugin} container={PluginAppTabpane} />
    </Frame>
  ),
} satisfies Story

export const CrashedPluginErrorBoundary = {
  parameters: {
    a11y: {
      // The fallback's stack trace TextArea has no associated label in
      // production markup (axe label). Left as-is so the real error UI is
      // covered.
      test: 'todo',
    },
  },
  beforeEach: () => {
    boundaryConsoleGuard = captureExpectedConsole('error', isExpectedPluginBoundaryDiagnostic)
    boundaryWindowErrors = []
    const onWindowError = (event: ErrorEvent) => {
      boundaryWindowErrors.push(event.message)
    }
    // Registering a user error listener makes the browser test runner route
    // the thrown render error through console.error, where the guard can
    // classify it instead of printing it as an unexpected diagnostic.
    window.addEventListener('error', onWindowError)
    stopBoundaryWindowCapture = () => window.removeEventListener('error', onWindowError)
    return () => {
      stopBoundaryWindowCapture?.()
      stopBoundaryWindowCapture = undefined
      boundaryConsoleGuard?.restore()
      boundaryConsoleGuard = undefined
      boundaryWindowErrors = []
    }
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    expect(
      canvas.getByText(i18next.t('others:PluginErrTitle', { name: brokenPlugin.name })),
    ).toBeVisible()
    expect(canvas.getByText(i18next.t('others:PluginErrorMsg'))).toBeVisible()

    const fallback = canvasElement.querySelector('#broken-plugin')
    expect(fallback).toBeInstanceOf(HTMLElement)
    expect(fallback?.classList.contains('poi-app-tabpane')).toBe(true)

    const stackTrace = canvas.getByRole('textbox')
    expect(stackTrace).toBeInstanceOf(HTMLTextAreaElement)
    if (!(stackTrace instanceof HTMLTextAreaElement)) throw new Error('stack trace not rendered')
    expect(stackTrace.value).toContain(BROKEN_PLUGIN_ERROR)

    // The render-phase diagnostics are complete by the time `play` runs. Stop
    // intercepting now so a later failure is reported normally; the counts of
    // React's dev rethrow and component-stack messages vary by runner/build.
    const guard = boundaryConsoleGuard
    boundaryConsoleGuard = undefined
    guard?.restore()
    stopBoundaryWindowCapture?.()
    stopBoundaryWindowCapture = undefined

    // Every window error captured during the throw must be the intentional
    // one; any other console error was forwarded and is asserted below.
    expect(
      boundaryWindowErrors.every((message) => message.includes(BROKEN_PLUGIN_ERROR)),
    ).toBe(true)
    expect(guard?.unexpected ?? []).toEqual([])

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

/**
 * A plugin may ship a settings page, but the tab wrapper still mounts only its
 * main view. The settings component is rendered by PluginSettingWrapper in
 * Settings -> Plugins, so it must not leak into the tab content here.
 */
export const PluginWithSettings = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    expect(canvas.getByText(HEALTHY_PLUGIN_NAME)).toBeVisible()
    expect(canvas.getByText('Tab view of a plugin that also ships a settings page.')).toBeVisible()
    expect(canvas.queryByText('Fleet Viewer settings')).toBeNull()

    const container = canvasElement.querySelector('#settings-plugin')
    expect(container).toBeInstanceOf(HTMLElement)
    expect(container?.classList.contains('poi-app-tabpane')).toBe(true)

    const warnings = canvas.getByRole('checkbox', { name: 'Show resupply warnings' })
    expect(warnings).toBeChecked()
    await userEvent.click(warnings)
    expect(warnings).not.toBeChecked()
    expect(canvas.getByText('Warnings hidden')).toBeVisible()
  },
  render: () => (
    <Frame>
      <PluginWrap plugin={pluginWithSettings} container={PluginAppTabpane} />
    </Frame>
  ),
} satisfies Story
