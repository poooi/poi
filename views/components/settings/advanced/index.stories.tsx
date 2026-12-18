import type { Meta, StoryObj } from '@storybook/react-vite'

import React from 'react'
import { expect, fireEvent, userEvent, waitFor, within } from 'storybook/test'
import { styled } from 'styled-components'
import ModalTrigger from 'views/components/etc/modal'
import { getStore } from 'views/create-store'
import i18next from 'views/env-parts/i18next'

import { createPresetPortState } from '../../../../.storybook/fixtures/presets'
import { AdvancedSettings } from './index'
import { LimitFps } from './limit-fps'
import { McpConfig } from './mcp-config'

const Frame = styled.div`
  width: 820px;
`

/** Switch rows may append a "Restart required" tag to the label, so match by prefix. */
const switchNamed = (label: string) => (name: string) => name.startsWith(label)

const meta = {
  component: AdvancedSettings,
  parameters: {
    layout: 'centered',
    portState: createPresetPortState({
      config: {
        poi: {
          misc: {
            disablehwaccel: false,
            trustedCerts: ['trusted-fingerprint'],
          },
        },
      },
    }),
  },
  title: 'Settings/Advanced',
} satisfies Meta<typeof AdvancedSettings>

export default meta

type Story = StoryObj<typeof meta>

export const AdvancedPage = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    const hardwareAcceleration = canvas.getByRole('checkbox', {
      name: switchNamed(i18next.t('setting:Disable Hardware Acceleration')),
    })
    expect(hardwareAcceleration).not.toBeChecked()
    expect(
      within(hardwareAcceleration.closest('label') ?? canvasElement).getByText(
        i18next.t('setting:Restart required'),
      ),
    ).toBeVisible()
    await userEvent.click(hardwareAcceleration)
    await waitFor(() => expect(getStore('config.poi.misc.disablehwaccel')).toBe(true))

    for (const section of [
      'Storage',
      'System',
      'Game access workarounds',
      'Privacy',
      'MCP server',
    ]) {
      expect(canvas.getByRole('heading', { name: i18next.t(`setting:${section}`) })).toBeVisible()
    }
  },
  render: () => (
    <Frame>
      <AdvancedSettings />
    </Frame>
  ),
} satisfies Story

/** Clearing data is irreversible, so each action waits for confirmation in a dialog. */
export const ClearDataAsksFirst = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const body = within(document.body)

    await userEvent.click(
      canvas.getByRole('button', {
        name: `${i18next.t('setting:Revoke trusted / ignored certificates')}…`,
      }),
    )
    // The dialog fades in, so assert presence rather than visibility to stay timing-independent.
    await waitFor(() =>
      expect(body.getByText(i18next.t('setting:confirm-revoke-certificates'))).toBeInTheDocument(),
    )
    // Nothing is cleared until the dialog is confirmed.
    expect(getStore('config.poi.misc.trustedCerts')).toEqual(['trusted-fingerprint'])

    await userEvent.click(body.getByRole('button', { name: i18next.t('others:Confirm') }))
    await waitFor(() => expect(getStore('config.poi.misc.trustedCerts')).toEqual([]))
  },
  render: () => (
    <Frame>
      <ModalTrigger />
      <AdvancedSettings />
    </Frame>
  ),
} satisfies Story

/** The MCP server section with the server on: token controls appear, and regenerating asks first. */
export const McpServerEnabled = {
  parameters: {
    portState: createPresetPortState({
      config: {
        poi: {
          mcp: {
            enabled: true,
            port: 17251,
            token: 'story-token',
            allow: { screenshot: false },
          },
        },
      },
    }),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const body = within(document.body)

    const token = canvas.getByLabelText(i18next.t('setting:Access token'))
    expect(token).toHaveAttribute('type', 'password')
    expect(token).toHaveValue('story-token')
    await userEvent.click(canvas.getByRole('button', { name: i18next.t('setting:Show token') }))
    expect(token).toHaveAttribute('type', 'text')

    await userEvent.click(
      canvas.getByRole('button', { name: `${i18next.t('setting:Regenerate token')}…` }),
    )
    await waitFor(() =>
      expect(body.getByText(i18next.t('setting:confirm-regenerate-mcp-token'))).toBeInTheDocument(),
    )
    expect(getStore('config.poi.mcp.token')).toBe('story-token')
    await userEvent.click(body.getByRole('button', { name: i18next.t('others:Confirm') }))
    await waitFor(() => expect(getStore('config.poi.mcp.token')).toMatch(/^[\w-]{32}$/))

    await userEvent.click(
      canvas.getByRole('checkbox', { name: i18next.t('setting:Allow screenshots') }),
    )
    await waitFor(() => expect(getStore('config.poi.mcp.allow.screenshot')).toBe(true))
  },
  render: () => (
    <Frame>
      <ModalTrigger />
      <McpConfig />
    </Frame>
  ),
} satisfies Story

/**
 * `LimitFps` is a production sub-panel but no tab mounts it yet (nothing reads
 * poi.misc.limitFps), so render the component directly to keep the state selectable.
 */
export const LimitFpsEnabled = {
  parameters: {
    portState: createPresetPortState({
      config: {
        poi: {
          misc: {
            limitFps: {
              enabled: true,
              value: 60,
            },
          },
        },
      },
    }),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const limitSwitch = canvas.getByRole('checkbox', {
      name: i18next.t('setting:Limit max FPS'),
    })
    const slider = canvas.getByRole('slider')

    expect(limitSwitch).toBeChecked()
    expect(slider).toHaveAttribute('aria-valuenow', '60')
    expect(slider).not.toHaveAttribute('aria-disabled', 'true')

    slider.focus()
    fireEvent.keyDown(slider, { key: 'ArrowRight' })
    await waitFor(() => expect(slider).toHaveAttribute('aria-valuenow', '65'))
    fireEvent.keyUp(slider, { key: 'ArrowRight' })
    await waitFor(() => expect(getStore('config.poi.misc.limitFps.value')).toBe(65))

    await userEvent.click(limitSwitch)
    await waitFor(() => expect(getStore('config.poi.misc.limitFps.enabled')).toBe(false))
    expect(slider).toHaveAttribute('aria-disabled', 'true')

    // Restore the advertised enabled state for the final canvas.
    await userEvent.click(limitSwitch)
    await waitFor(() => expect(getStore('config.poi.misc.limitFps.enabled')).toBe(true))
    expect(slider).not.toHaveAttribute('aria-disabled', 'true')
  },
  render: () => (
    <Frame>
      <LimitFps />
    </Frame>
  ),
} satisfies Story
