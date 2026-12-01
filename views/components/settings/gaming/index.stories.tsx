import type { Meta, StoryObj } from '@storybook/react-vite'

import React from 'react'
import { expect, fireEvent, userEvent, waitFor, within } from 'storybook/test'
import { styled } from 'styled-components'
import { getStore } from 'views/create-store'
import i18next from 'views/env-parts/i18next'

import { createPresetPortState } from '../../../../.storybook/fixtures/presets'
import { GamingConfig } from './index'

const Frame = styled.div`
  width: 760px;
`

const meta = {
  component: GamingConfig,
  parameters: {
    layout: 'centered',
    portState: createPresetPortState(),
  },
  title: 'Settings/Gaming',
} satisfies Meta<typeof GamingConfig>

export default meta

type Story = StoryObj<typeof meta>

export const NotificationsAndPreSortieChecks = {
  parameters: {
    a11y: {
      // Production FormGroup labels are not associated with their numeric
      // inputs, and several switches are named only by adjacent form labels
      // (axe label). Legacy settings markup, left as-is.
      test: 'todo',
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    const expeditionSwitch = canvas.getByRole('checkbox', {
      name: i18next.t('setting:Expedition'),
    })
    expect(expeditionSwitch).toBeChecked()
    await userEvent.click(expeditionSwitch)
    await waitFor(() => expect(getStore('config.poi.notify.expedition.enabled')).toBe(false))

    const shipSlots = canvas.getByRole('checkbox', { name: i18next.t('setting:ship slots') })
    expect(shipSlots).not.toBeChecked()
    await userEvent.click(shipSlots)
    await waitFor(() => expect(getStore('config.poi.mapStartCheck.ship.enable')).toBe(true))

    await waitFor(() => expect(shipSlots).toBeChecked())
    // Slot-check thresholds are the 0..1000 numeric inputs; ship comes first.
    const threshold = canvas
      .getAllByRole('spinbutton')
      .filter((element) => element.getAttribute('max') === '1000')[0]
    expect(threshold).toBeEnabled()
    fireEvent.change(threshold, { target: { value: '5' } })
    await waitFor(() => expect(getStore('config.poi.mapStartCheck.ship.minFreeSlots')).toBe(5))

    const unusedEquipment = canvas.getByRole('checkbox', {
      name: 'Display Unused Equipment Slot Notification',
    })
    await userEvent.click(unusedEquipment)
    await waitFor(() => expect(getStore('config.poi.unusedEquipmentSlotCheck.enable')).toBe(true))

    const ignoreUnlocked = canvas.getByRole('checkbox', { name: 'Ignore Unlocked Ships' })
    expect(ignoreUnlocked).toBeEnabled()
    await userEvent.click(ignoreUnlocked)
    await waitFor(() =>
      expect(getStore('config.poi.unusedEquipmentSlotCheck.ignoreUnlocked')).toBe(true),
    )

    const eventShipLocking = canvas.getByRole('checkbox', {
      name: i18next.t('setting:Display Event Ship Locking Notification'),
    })
    await userEvent.click(eventShipLocking)
    await waitFor(() => expect(getStore('config.poi.eventSortieCheck.enable')).toBe(false))

    await userEvent.click(
      canvas.getByRole('checkbox', { name: i18next.t('setting:Enable notification') }),
    )
    await waitFor(() => expect(getStore('config.poi.notify.enabled')).toBe(false))
    await waitFor(() => expect(expeditionSwitch).toBeDisabled())
  },
  render: () => (
    <Frame>
      <GamingConfig />
    </Frame>
  ),
} satisfies Story

export const NotificationsDisabled = {
  parameters: {
    a11y: {
      // Same adjacent-only form labels as NotificationsAndPreSortieChecks.
      test: 'todo',
    },
    portState: createPresetPortState({
      config: {
        poi: {
          notify: {
            enabled: false,
          },
        },
      },
    }),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    expect(
      canvas.getByRole('checkbox', { name: i18next.t('setting:Enable notification') }),
    ).not.toBeChecked()
    expect(canvas.getByRole('checkbox', { name: i18next.t('setting:Expedition') })).toBeDisabled()
    expect(canvas.getByRole('slider')).toHaveAttribute('aria-disabled', 'true')
  },
  render: () => (
    <Frame>
      <GamingConfig />
    </Frame>
  ),
} satisfies Story
