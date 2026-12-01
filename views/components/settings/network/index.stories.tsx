import type { Meta, StoryObj } from '@storybook/react-vite'

import React from 'react'
import { expect, fireEvent, userEvent, waitFor, within } from 'storybook/test'
import { styled } from 'styled-components'
import { getStore } from 'views/create-store'
import i18next from 'views/env-parts/i18next'

import { createPresetPortState } from '../../../../.storybook/fixtures/presets'
import { NetworkConfig } from './index'

const Frame = styled.div`
  width: 760px;
`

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
  parameters: {
    a11y: {
      // Production proxy fields use FormGroup labels that are not associated
      // with their inputs (axe label). Legacy settings markup, left as-is.
      test: 'todo',
    },
  },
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
    a11y: {
      // Same unassociated proxy/CA form labels as ProxyModes.
      test: 'todo',
    },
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
