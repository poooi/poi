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

const NOTIFY_TYPES = [
  'Construction',
  'Expedition',
  'Repair',
  'Morale',
  'Battleend',
  'Others',
] as const

const meta = {
  component: GamingConfig,
  parameters: {
    a11y: {
      // Production FormGroup labels are not associated with their numeric
      // inputs, and several switches are named only by adjacent form labels
      // (axe label). Legacy settings markup, left as-is.
      test: 'todo',
    },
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
      name: i18next.t('Display Unused Equipment Slot Notification', { ns: 'setting' }),
    })
    await userEvent.click(unusedEquipment)
    await waitFor(() => expect(getStore('config.poi.unusedEquipmentSlotCheck.enable')).toBe(true))

    const ignoreUnlocked = canvas.getByRole('checkbox', {
      name: i18next.t('Ignore Unlocked Ships', { ns: 'setting' }),
    })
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

    const master = canvas.getByRole('checkbox', {
      name: i18next.t('setting:Enable notification'),
    })
    await userEvent.click(master)
    await waitFor(() => expect(getStore('config.poi.notify.enabled')).toBe(false))
    await waitFor(() => expect(expeditionSwitch).toBeDisabled())

    // Keep the comprehensive page in an interactive, enabled notification state.
    await userEvent.click(master)
    await waitFor(() => expect(getStore('config.poi.notify.enabled')).toBe(true))
    await waitFor(() => expect(expeditionSwitch).toBeEnabled())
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
    const master = canvas.getByRole('checkbox', {
      name: i18next.t('setting:Enable notification'),
    })
    const typeSwitches = NOTIFY_TYPES.map((type) =>
      canvas.getByRole('checkbox', { name: i18next.t(`setting:${type}`) }),
    )
    const volume = canvas.getByRole('slider')
    // Only the two notification delay/morale inputs; the pre-sortie threshold
    // inputs stay disabled independently of the notification master switch.
    const valueInputs = canvas
      .getAllByRole('spinbutton')
      .filter((element) => ['7200', '49'].includes(element.getAttribute('max') ?? ''))
    expect(valueInputs).toHaveLength(2)

    expect(master).not.toBeChecked()
    for (const typeSwitch of typeSwitches) expect(typeSwitch).toBeDisabled()
    expect(volume).toHaveAttribute('aria-disabled', 'true')
    for (const input of valueInputs) expect(input).toBeDisabled()

    // Turning notifications back on re-enables every dependent control.
    await userEvent.click(master)
    await waitFor(() => expect(getStore('config.poi.notify.enabled')).toBe(true))
    for (const typeSwitch of typeSwitches) expect(typeSwitch).toBeEnabled()
    expect(volume).not.toHaveAttribute('aria-disabled', 'true')
    for (const input of valueInputs) expect(input).toBeEnabled()
    expect(
      canvas.getByText(
        i18next.t('setting:Heavily damaged notification is managed by Prophet plugin'),
      ),
    ).toBeVisible()

    // Restore the advertised muted state for the final canvas.
    await userEvent.click(master)
    await waitFor(() => expect(getStore('config.poi.notify.enabled')).toBe(false))
    for (const typeSwitch of typeSwitches) expect(typeSwitch).toBeDisabled()
    expect(volume).toHaveAttribute('aria-disabled', 'true')
    for (const input of valueInputs) expect(input).toBeDisabled()
  },
  render: () => (
    <Frame>
      <GamingConfig />
    </Frame>
  ),
} satisfies Story

/**
 * The comprehensive Gaming page state: notification and pre-sortie sections are
 * both mounted and their controls write to config.
 */
export const FullGamingPage = {
  ...NotificationsAndPreSortieChecks,
} satisfies Story

export const NotificationMuted = {
  ...NotificationsDisabled,
} satisfies Story

export const NotificationAllEnabled = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    expect(
      canvas.getByRole('checkbox', { name: i18next.t('setting:Enable notification') }),
    ).toBeChecked()

    for (const type of NOTIFY_TYPES) {
      const typeSwitch = canvas.getByRole('checkbox', { name: i18next.t(`setting:${type}`) })
      expect(typeSwitch).toBeChecked()
      expect(typeSwitch).toBeEnabled()
    }

    const volume = canvas.getByRole('slider')
    expect(volume).toHaveAttribute('aria-valuenow', '0.8')
    expect(volume).not.toHaveAttribute('aria-disabled', 'true')

    volume.focus()
    await userEvent.keyboard('{ArrowRight}')
    await waitFor(() => expect(getStore('config.poi.notify.volume')).toBeCloseTo(0.85))

    const construction = canvas.getByRole('checkbox', {
      name: i18next.t('setting:Construction'),
    })
    await userEvent.click(construction)
    await waitFor(() => expect(getStore('config.poi.notify.construction.enabled')).toBe(false))
    expect(construction).not.toBeChecked()

    // Restore the advertised all-enabled state for the final canvas.
    await userEvent.click(construction)
    await waitFor(() => expect(getStore('config.poi.notify.construction.enabled')).toBe(true))
    expect(construction).toBeChecked()
    for (const type of NOTIFY_TYPES) {
      expect(canvas.getByRole('checkbox', { name: i18next.t(`setting:${type}`) })).toBeChecked()
    }

    expect(
      canvas.getByText(
        i18next.t('setting:Heavily damaged notification is managed by Prophet plugin'),
      ),
    ).toBeVisible()
  },
  render: () => (
    <Frame>
      <GamingConfig />
    </Frame>
  ),
} satisfies Story

export const PreSortieChecksEnabled = {
  parameters: {
    portState: createPresetPortState({
      config: {
        poi: {
          eventSortieCheck: {
            enable: true,
          },
          expeditionResupplyCheck: {
            enable: true,
          },
          mapStartCheck: {
            item: {
              enable: true,
              minFreeSlots: 8,
            },
            ship: {
              enable: true,
              minFreeSlots: 5,
            },
          },
          unusedEquipmentSlotCheck: {
            enable: true,
            ignoreUnlocked: true,
          },
        },
      },
    }),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    const shipSlots = canvas.getByRole('checkbox', { name: i18next.t('setting:ship slots') })
    const itemSlots = canvas.getByRole('checkbox', { name: i18next.t('setting:item slots') })
    expect(shipSlots).toBeChecked()
    expect(itemSlots).toBeChecked()

    const thresholds = canvas
      .getAllByRole('spinbutton')
      .filter((element) => element.getAttribute('max') === '1000')
    expect(thresholds).toHaveLength(2)
    expect(thresholds[0]).toHaveValue('5')
    expect(thresholds[1]).toHaveValue('8')

    fireEvent.change(thresholds[0], { target: { value: '7' } })
    await waitFor(() => expect(getStore('config.poi.mapStartCheck.ship.minFreeSlots')).toBe(7))

    fireEvent.change(thresholds[1], { target: { value: '9' } })
    await waitFor(() => expect(getStore('config.poi.mapStartCheck.item.minFreeSlots')).toBe(9))

    const unusedEquipment = canvas.getByRole('checkbox', {
      name: i18next.t('Display Unused Equipment Slot Notification', { ns: 'setting' }),
    })
    const ignoreUnlocked = canvas.getByRole('checkbox', {
      name: i18next.t('Ignore Unlocked Ships', { ns: 'setting' }),
    })
    expect(unusedEquipment).toBeChecked()
    expect(ignoreUnlocked).toBeChecked()
    expect(ignoreUnlocked).toBeEnabled()

    await userEvent.click(ignoreUnlocked)
    await waitFor(() =>
      expect(getStore('config.poi.unusedEquipmentSlotCheck.ignoreUnlocked')).toBe(false),
    )

    const eventShipLocking = canvas.getByRole('checkbox', {
      name: i18next.t('setting:Display Event Ship Locking Notification'),
    })
    expect(eventShipLocking).toBeChecked()
    await userEvent.click(eventShipLocking)
    await waitFor(() => expect(getStore('config.poi.eventSortieCheck.enable')).toBe(false))

    const expeditionResupply = canvas.getByRole('checkbox', {
      name: i18next.t('Display Expedition Resupply Notification', { ns: 'setting' }),
    })
    expect(expeditionResupply).toBeChecked()
    await userEvent.click(expeditionResupply)
    await waitFor(() => expect(getStore('config.poi.expeditionResupplyCheck.enable')).toBe(false))

    // Restore the advertised all-checks-enabled state for the final canvas.
    await userEvent.click(ignoreUnlocked)
    await waitFor(() =>
      expect(getStore('config.poi.unusedEquipmentSlotCheck.ignoreUnlocked')).toBe(true),
    )
    await userEvent.click(eventShipLocking)
    await waitFor(() => expect(getStore('config.poi.eventSortieCheck.enable')).toBe(true))
    await userEvent.click(expeditionResupply)
    await waitFor(() => expect(getStore('config.poi.expeditionResupplyCheck.enable')).toBe(true))
    expect(ignoreUnlocked).toBeChecked()
    expect(eventShipLocking).toBeChecked()
    expect(expeditionResupply).toBeChecked()
  },
  render: () => (
    <Frame>
      <GamingConfig />
    </Frame>
  ),
} satisfies Story
