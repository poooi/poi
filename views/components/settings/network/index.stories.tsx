import type { Meta, StoryObj } from '@storybook/react-vite'

import fs from 'fs-extra'
import React from 'react'
import { expect, fireEvent, fn, spyOn, userEvent, waitFor, within } from 'storybook/test'
import { styled } from 'styled-components'
import { getStore } from 'views/create-store'
import i18next from 'views/env-parts/i18next'

import { type ConsoleMatcher, captureExpectedConsole } from '../../../../.storybook/console-guard'
import { createPresetPortState } from '../../../../.storybook/fixtures/presets'
import { NetworkConfig } from './index'

const Frame = styled.div`
  width: 760px;
`

// The failure cases below deliberately exercise the production error path, so
// the component logs the thrown error. Match that exact message and let
// any other console error escape to the real console.
const CONNECTION_TEST_ERRORS = new Set(['certificate file is not readable'])

const isExpectedConnectionDiagnostic: ConsoleMatcher = (args) => {
  const [diagnostic] = args
  return diagnostic instanceof Error && CONNECTION_TEST_ERRORS.has(diagnostic.message)
}

const getProxySelect = (canvasElement: HTMLElement): HTMLSelectElement => {
  const select = canvasElement.querySelector('select')
  expect(select).toBeInstanceOf(HTMLSelectElement)
  if (!(select instanceof HTMLSelectElement)) throw new Error('proxy type select not rendered')
  return select
}

const meta = {
  component: NetworkConfig,
  parameters: {
    layout: 'centered',
    portState: createPresetPortState(),
  },
  title: 'Settings/Network',
} satisfies Meta<typeof NetworkConfig>

export default meta

type Story = StoryObj<typeof meta>

export const ProxyModes = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    expect(canvas.getByText(i18next.t('setting:Will connect to server directly'))).toBeVisible()

    await userEvent.selectOptions(getProxySelect(canvasElement), 'http')
    await waitFor(() => expect(getStore('config.proxy.use')).toBe('http'))

    const httpInputs = canvas.getAllByRole('textbox')
    expect(httpInputs.length).toBeGreaterThanOrEqual(2)
    await userEvent.clear(httpInputs[0])
    await userEvent.type(httpInputs[0], 'proxy.example.com')
    await waitFor(() => expect(getStore('config.proxy.http.host')).toBe('proxy.example.com'))

    const port = canvas.getByRole('spinbutton')
    expect(port).toHaveProperty('value', '8118')
    fireEvent.change(port, { target: { value: '8888' } })
    await waitFor(() => expect(getStore('config.proxy.http.port')).toBe(8888))

    const requirePassword = canvas.getByRole('checkbox', {
      name: i18next.t('setting:Proxy server requires password'),
    })
    expect(requirePassword).not.toBeChecked()
    await userEvent.click(requirePassword)
    await waitFor(() => expect(getStore('config.proxy.http.requirePassword')).toBe(true))

    const credentialInputs = canvas.getAllByRole('textbox')
    expect(credentialInputs).toHaveLength(3)
    await userEvent.clear(credentialInputs[1])
    await userEvent.type(credentialInputs[1], 'teitoku')
    await waitFor(() => expect(getStore('config.proxy.http.username')).toBe('teitoku'))

    await userEvent.type(credentialInputs[2], 'secret')
    await waitFor(() => expect(getStore('config.proxy.http.password')).toBe('secret'))

    await userEvent.selectOptions(getProxySelect(canvasElement), 'socks5')
    await waitFor(() => expect(getStore('config.proxy.use')).toBe('socks5'))
    expect(canvas.getByRole('spinbutton')).toHaveProperty('value', '1080')
    expect(
      canvas.queryByRole('checkbox', {
        name: i18next.t('setting:Proxy server requires password'),
      }),
    ).toBeNull()

    await userEvent.selectOptions(getProxySelect(canvasElement), 'pac')
    await waitFor(() => expect(getStore('config.proxy.use')).toBe('pac'))
    const pacAddress = canvas.getByRole('textbox')
    await userEvent.type(pacAddress, 'https://proxy.example.com/proxy.pac')
    await waitFor(() =>
      expect(getStore('config.proxy.pacAddr')).toBe('https://proxy.example.com/proxy.pac'),
    )

    await userEvent.selectOptions(getProxySelect(canvasElement), 'none')
    await waitFor(() => expect(getStore('config.proxy.use')).toBe('none'))
    expect(canvas.getByText(i18next.t('setting:Will connect to server directly'))).toBeVisible()
  },
  render: () => (
    <Frame>
      <NetworkConfig />
    </Frame>
  ),
} satisfies Story

export const CustomCertificateAuthority = {
  parameters: {
    portState: createPresetPortState({
      config: {
        poi: {
          network: {
            customCertificateAuthority: 'certs/ca.pem',
          },
        },
      },
    }),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    expect(
      canvas.getByText(i18next.t('setting:custom-certificate-authority-description')),
    ).toBeVisible()
    expect(canvas.getByRole('button', { name: i18next.t('setting:Test') })).toBeVisible()

    await userEvent.click(canvas.getByRole('button', { name: i18next.t('setting:Delete') }))
    await waitFor(() => expect(getStore('config.poi.network.customCertificateAuthority')).toBe(''))
    expect(canvas.queryByRole('button', { name: i18next.t('setting:Test') })).toBeNull()
  },
  render: () => (
    <Frame>
      <NetworkConfig />
    </Frame>
  ),
} satisfies Story

export const DirectNoProxy = {
  parameters: {
    portState: createPresetPortState({
      config: {
        proxy: {
          use: 'none',
        },
      },
    }),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const select = getProxySelect(canvasElement)

    expect(select.value).toBe('none')
    expect(canvas.getByText(i18next.t('setting:Will connect to server directly'))).toBeVisible()
    expect(canvas.queryByRole('textbox')).toBeNull()
    expect(canvas.queryByRole('spinbutton')).toBeNull()
    expect(
      canvas.queryByRole('checkbox', {
        name: i18next.t('setting:Proxy server requires password'),
      }),
    ).toBeNull()
    expect(getStore('config.proxy.use')).toBe('none')
  },
  render: () => (
    <Frame>
      <NetworkConfig />
    </Frame>
  ),
} satisfies Story

export const HttpProxyWithAuth = {
  parameters: {
    portState: createPresetPortState({
      config: {
        proxy: {
          use: 'http',
        },
      },
    }),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const select = getProxySelect(canvasElement)

    expect(select.value).toBe('http')
    expect(canvas.getByText(i18next.t('setting:Proxy server address'))).toBeVisible()
    expect(canvas.getByText(i18next.t('setting:Proxy server port'))).toBeVisible()

    const [host, username, password] = canvas.getAllByRole('textbox')
    const port = canvas.getByRole('spinbutton')
    const requirePassword = canvas.getByRole('checkbox', {
      name: i18next.t('setting:Proxy server requires password'),
    })

    expect(host).toHaveValue('127.0.0.1')
    expect(port).toHaveValue('8118')
    expect(requirePassword).not.toBeChecked()
    expect(username).toBeDisabled()
    expect(password).toBeDisabled()

    await userEvent.clear(host)
    await userEvent.type(host, 'proxy.example.com')
    await waitFor(() => expect(getStore('config.proxy.http.host')).toBe('proxy.example.com'))
    expect(typeof getStore('config.proxy.http.host')).toBe('string')

    fireEvent.change(port, { target: { value: '70000' } })
    expect(
      canvas.getByText(i18next.t('setting:proxy-port-invalid', { min: 1, max: 65535 })),
    ).toBeVisible()

    fireEvent.change(port, { target: { value: '8080' } })
    await waitFor(() => expect(getStore('config.proxy.http.port')).toBe(8080))
    expect(typeof getStore('config.proxy.http.port')).toBe('number')
    expect(
      canvas.queryByText(i18next.t('setting:proxy-port-invalid', { min: 1, max: 65535 })),
    ).toBeNull()

    const allowDirectFallback = canvas.getByRole('checkbox', {
      name: i18next.t('setting:Allow direct fallback'),
    })
    expect(allowDirectFallback).not.toBeChecked()
    await userEvent.click(allowDirectFallback)
    await waitFor(() => expect(getStore('config.proxy.allowDirectFallback')).toBe(true))

    await userEvent.click(requirePassword)
    await waitFor(() => expect(getStore('config.proxy.http.requirePassword')).toBe(true))
    expect(username).toBeEnabled()
    expect(password).toBeEnabled()

    await userEvent.clear(username)
    await userEvent.type(username, 'teitoku')
    await waitFor(() => expect(getStore('config.proxy.http.username')).toBe('teitoku'))

    await userEvent.type(password, 'secret')
    await waitFor(() => expect(getStore('config.proxy.http.password')).toBe('secret'))
    expect(typeof getStore('config.proxy.http.password')).toBe('string')
  },
  render: () => (
    <Frame>
      <NetworkConfig />
    </Frame>
  ),
} satisfies Story

export const Socks5Proxy = {
  parameters: {
    portState: createPresetPortState({
      config: {
        proxy: {
          use: 'socks5',
        },
      },
    }),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const select = getProxySelect(canvasElement)

    expect(select.value).toBe('socks5')
    const host = canvas.getByRole('textbox')
    const port = canvas.getByRole('spinbutton')
    expect(host).toHaveValue('127.0.0.1')
    expect(port).toHaveValue('1080')
    expect(
      canvas.queryByRole('checkbox', {
        name: i18next.t('setting:Proxy server requires password'),
      }),
    ).toBeNull()

    await userEvent.clear(host)
    await userEvent.type(host, 'socks.example.com')
    await waitFor(() => expect(getStore('config.proxy.socks5.host')).toBe('socks.example.com'))

    fireEvent.change(port, { target: { value: '1081' } })
    await waitFor(() => expect(getStore('config.proxy.socks5.port')).toBe(1081))
    expect(typeof getStore('config.proxy.socks5.port')).toBe('number')
  },
  render: () => (
    <Frame>
      <NetworkConfig />
    </Frame>
  ),
} satisfies Story

export const PacScriptProxy = {
  parameters: {
    portState: createPresetPortState({
      config: {
        proxy: {
          pacAddr: '',
          use: 'pac',
        },
      },
    }),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const select = getProxySelect(canvasElement)

    expect(select.value).toBe('pac')
    expect(canvas.getByText(i18next.t('setting:PAC address'))).toBeVisible()
    expect(canvas.queryByRole('spinbutton')).toBeNull()

    const pacAddress = canvas.getByRole('textbox')
    expect(pacAddress).toHaveValue('')
    await userEvent.type(pacAddress, 'https://proxy.example.com/proxy.pac')
    await waitFor(() =>
      expect(getStore('config.proxy.pacAddr')).toBe('https://proxy.example.com/proxy.pac'),
    )
    expect(pacAddress).toHaveValue('https://proxy.example.com/proxy.pac')
    expect(typeof getStore('config.proxy.pacAddr')).toBe('string')
  },
  render: () => (
    <Frame>
      <NetworkConfig />
    </Frame>
  ),
} satisfies Story

export const ConnectionTestAndCA = {
  parameters: {
    portState: createPresetPortState({
      config: {
        poi: {
          network: {
            customCertificateAuthority: 'certs/ca.pem',
          },
        },
        proxy: {
          use: 'none',
        },
      },
    }),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const originalFetch = globalThis.fetch
    const originalToast = window.toast
    const toastMock = fn<typeof window.toast>()
    const fetchMock = fn<typeof fetch>()
    const readFileSpy = spyOn(fs, 'readFile')
    const consoleGuard = captureExpectedConsole('error', isExpectedConnectionDiagnostic)
    globalThis.fetch = fetchMock
    window.toast = toastMock

    try {
      const startTest = canvas.getByRole('button', {
        name: i18next.t('setting:Start testing'),
      })
      const toastTitle = i18next.t('setting:Connection test')

      fetchMock.mockImplementation(async (input) => {
        if (input === 'https://play.games.dmm.com/game/kancolle') {
          const res = new Response('ok', { status: 200 })
          Object.defineProperty(res, 'url', { value: 'https://play.games.dmm.com/game/kancolle' })
          return res
        }
        return new Response(null, { status: 204 })
      })
      await userEvent.click(startTest)
      await waitFor(() =>
        expect(toastMock).toHaveBeenCalledWith(i18next.t('setting:Your connection looks good'), {
          type: 'success',
          title: toastTitle,
        }),
      )
      expect(fetchMock).toHaveBeenCalledWith(
        'https://play.games.dmm.com/game/kancolle',
        expect.objectContaining({ signal: expect.anything() }),
      )
      expect(fetchMock).toHaveBeenCalledWith(
        'https://www.google.com/gen_204',
        expect.objectContaining({ signal: expect.anything() }),
      )
      expect(canvas.getByTestId('connection-diagnostics-results')).toBeVisible()
      expect(canvas.getByTestId('diagnostic-target-dmm')).toBeVisible()
      expect(canvas.getByTestId('diagnostic-target-google')).toBeVisible()
      expect(
        canvas.getByRole('button', { name: i18next.t('setting:Copy diagnostics') }),
      ).toBeVisible()
      await waitFor(() => expect(startTest).toBeEnabled())

      toastMock.mockClear()
      fetchMock.mockImplementation(async (input) => {
        if (input === 'https://play.games.dmm.com/game/kancolle') {
          const res = new Response('region blocked', { status: 200 })
          Object.defineProperty(res, 'url', {
            value: 'https://play.games.dmm.com/not-available-in-your-region',
          })
          return res
        }
        return new Response(null, { status: 503 })
      })
      await userEvent.click(startTest)
      await waitFor(() =>
        expect(toastMock).toHaveBeenCalledWith(
          i18next.t('setting:connection-test-failure-message'),
          { type: 'error', title: toastTitle },
        ),
      )
      expect(canvas.getByText(i18next.t('setting:diagnostic-dmm-region-warning'))).toBeVisible()
      await waitFor(() => expect(startTest).toBeEnabled())

      const testCertificate = canvas.getByRole('button', {
        name: i18next.t('setting:Test'),
      })
      const certificateTitle = i18next.t('setting:Custom Certificate Authority test')

      toastMock.mockClear()
      readFileSpy.mockRejectedValueOnce(new Error('certificate file is not readable'))
      await userEvent.click(testCertificate)
      await waitFor(() =>
        expect(toastMock).toHaveBeenCalledWith(i18next.t('setting:Certificate is invalid'), {
          type: 'error',
          title: certificateTitle,
        }),
      )

      toastMock.mockClear()
      readFileSpy.mockImplementationOnce(() =>
        Promise.resolve('-----BEGIN CERTIFICATE-----storybook-----END CERTIFICATE-----'),
      )
      await userEvent.click(testCertificate)
      await waitFor(() =>
        expect(toastMock).toHaveBeenCalledWith(i18next.t('setting:Certificate is valid'), {
          type: 'success',
          title: certificateTitle,
        }),
      )

      await userEvent.click(canvas.getByRole('button', { name: i18next.t('setting:Delete') }))
      await waitFor(() =>
        expect(getStore('config.poi.network.customCertificateAuthority')).toBe(''),
      )
      expect(canvas.queryByRole('button', { name: i18next.t('setting:Test') })).toBeNull()

      // The deliberate CA failure ran through the production error handler.
      const errorMessages = consoleGuard.expected
        .map(([diagnostic]) => diagnostic)
        .filter((diagnostic): diagnostic is Error => diagnostic instanceof Error)
        .map((diagnostic) => diagnostic.message)
      expect(errorMessages).toEqual(['certificate file is not readable'])
      expect(consoleGuard.unexpected).toEqual([])
    } finally {
      consoleGuard.restore()
      readFileSpy.mockRestore()
      window.toast = originalToast
      globalThis.fetch = originalFetch
    }
  },
  render: () => (
    <Frame>
      <NetworkConfig />
    </Frame>
  ),
} satisfies Story
