import type { Meta, StoryObj } from '@storybook/react-vite'

import React from 'react'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import { styled } from 'styled-components'
import i18next from 'views/env-parts/i18next'

import { createMockEquip, createMockOwnedEquip } from '../../../.storybook/fixtures/builders'
import { createPresetPortState } from '../../../.storybook/fixtures/presets'
import { eventShipTag, getEventShipTagDescription } from '../../../.storybook/fixtures/ship-tags'
import { ShipRow } from './ship-item'

type TextMatch = string | RegExp

const DAMECON_MASTER_ID = 43
const DAMECON_OWNED_ID = 122
const EX_TURBINE_OWNED_ID = 123

const Frame = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 600px;
`

const healthyState = createPresetPortState({
  info: {
    ships: {
      1: {
        api_bull: 25,
        api_cond: 85,
        api_exp: [822489, 29011, 67],
        api_fuel: 20,
        api_nowhp: 37,
        api_sally_area: 0,
      },
    },
  },
})

// A real damecon in a real ex-slot: the row still only renders the item icon,
// so the story asserts the equipment through the production slot tooltip.
const heavyDamageState = createPresetPortState({
  const: {
    $equips: {
      [DAMECON_MASTER_ID]: createMockEquip({
        api_id: DAMECON_MASTER_ID,
        api_name: '応急修理要員',
        api_rare: 2,
        api_type: [6, 6, 28, 28],
      }),
    },
  },
  fcd: {
    shiptag: eventShipTag,
  },
  info: {
    equips: {
      [DAMECON_OWNED_ID]: createMockOwnedEquip({
        api_id: DAMECON_OWNED_ID,
        api_slotitem_id: DAMECON_MASTER_ID,
      }),
    },
    ships: {
      2: {
        api_exp: [4800000, 12000, 42],
        api_slot: [105, 106, 107, 108, 116],
        api_slot_ex: DAMECON_OWNED_ID,
      },
    },
  },
})

const repairingState = createPresetPortState({
  info: {
    ships: {
      3: {
        api_ndock_time: 5_400_000,
      },
    },
  },
})

const shipTagState = createPresetPortState({
  fcd: {
    shiptag: eventShipTag,
  },
})

const fiveSlotsState = createPresetPortState({
  info: {
    equips: {
      [EX_TURBINE_OWNED_ID]: createMockOwnedEquip({
        api_id: EX_TURBINE_OWNED_ID,
        api_slotitem_id: 87,
      }),
    },
    ships: {
      4: {
        api_slot_ex: EX_TURBINE_OWNED_ID,
      },
    },
  },
})

// Kept from the earlier pass: six compact avatar rows at once catch layout and
// image-loading regressions that a single row cannot.
const fleetOverviewState = createPresetPortState()

const meta = {
  args: {
    enableAvatar: true,
    shipId: 1,
  },
  component: ShipRow,
  parameters: {
    layout: 'centered',
    portState: createPresetPortState(),
  },
  title: 'Ship/ShipItem',
} satisfies Meta<typeof ShipRow>

export default meta

type Story = StoryObj<typeof meta>

const getRow = (canvasElement: HTMLElement, shipId: number): HTMLElement => {
  const row = canvasElement.querySelector(`.ship-item[data-ship-id="${shipId}"]`)
  expect(row).toBeInstanceOf(HTMLElement)
  if (!(row instanceof HTMLElement)) throw new Error(`ship row ${shipId} was not rendered`)
  return row
}

const expectImagesLoaded = async (root: ParentNode) => {
  const images = Array.from(root.querySelectorAll<HTMLImageElement>('img'))
  expect(images.length).toBeGreaterThan(0)
  for (const image of images) {
    expect(image.src.startsWith('file:')).toBe(false)
    await waitFor(() => {
      expect(image.complete).toBe(true)
      expect(image.naturalWidth).toBeGreaterThan(0)
    })
  }
}

const getTooltipContaining = async (matcher: TextMatch): Promise<HTMLElement> => {
  let tooltip: HTMLElement | undefined
  await waitFor(() => {
    tooltip = Array.from(document.body.querySelectorAll<HTMLElement>('.bp6-tooltip')).find(
      (element) => {
        const content = element.querySelector<HTMLElement>('.bp6-popover-content')
        if (!content || content.getClientRects().length === 0) return false
        const text = content.textContent ?? ''
        return typeof matcher === 'string' ? text.includes(matcher) : matcher.test(text)
      },
    )
    expect(tooltip).toBeInstanceOf(HTMLElement)
  })
  if (!tooltip) throw new Error(`no open tooltip contained "${String(matcher)}"`)
  return tooltip
}

const hoverTooltip = async (target: Element | null, matcher: TextMatch): Promise<HTMLElement> => {
  expect(target).toBeInstanceOf(HTMLElement)
  if (!(target instanceof HTMLElement)) throw new Error('tooltip target was not rendered')
  await userEvent.hover(target)
  return getTooltipContaining(matcher)
}

export const HealthySparkled = {
  parameters: {
    a11y: {
      // Production ship rows render icon-only progress bars and images without names/alt,
      // and muted status text below AA contrast. Tracked in poi#2750.
      test: 'todo',
    },
    portState: healthyState,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const row = getRow(canvasElement, 1)

    expect(canvas.getByText(i18next.t('resources:秋月改'))).toBeVisible()
    expect(within(row).getByText('37 / 37')).toBeVisible()
    expect(within(row).getByText('85')).toBeVisible()
    expect(within(row).getByText(i18next.t('main:Lv', { level: 99 }))).toBeVisible()
    expect(row.querySelector('.ship-cond.poi-ship-cond-53')).toBeInstanceOf(HTMLElement)
    expect(row.querySelector('.ship-exp')?.textContent).toBe(
      i18next.t('main:NextExp', { nextExp: 29011 }),
    )

    // Akizuki Kai's real loadout is AACI and OASW capable.
    expect(within(row).getByText(i18next.t('main:AACI'))).toBeVisible()
    expect(within(row).getByText(i18next.t('main:OASW'))).toBeVisible()

    // Sparkled, fully supplied and untagged: no status label is shown.
    expect(row.querySelectorAll('.status-label .bp6-tag')).toHaveLength(0)

    // HP, experience and condition each expose their own detail tooltip.
    const hpTip = await hoverTooltip(row.querySelector('.ship-hp'), i18next.t('main:HP'))
    expect(hpTip.textContent).toContain('37 / 37')

    const expTip = await hoverTooltip(
      row.querySelector('.ship-exp'),
      i18next.t('main:NextExp', { nextExp: 29011 }),
    )
    expect(expTip.textContent).toContain(i18next.t('main:Lv', { level: 99 }))
    expect(expTip.textContent).toContain(i18next.t('main:TotalExp', { exp: 822489 }))
    expect(expTip.textContent).toContain(i18next.t('main:NextExp', { nextExp: 29011 }))

    const condTip = await hoverTooltip(row.querySelector('.ship-cond'), i18next.t('main:Morale'))
    expect(condTip.textContent).toContain('85')

    await expectImagesLoaded(row)
  },
  render: (args) => (
    <Frame>
      <ShipRow {...args} />
    </Frame>
  ),
} satisfies Story

export const HeavyDamage = {
  args: {
    shipId: 2,
  },
  parameters: {
    a11y: {
      // Production ship rows render icon-only progress bars and images without names/alt,
      // and muted status text below AA contrast. Tracked in poi#2750.
      test: 'todo',
    },
    portState: heavyDamageState,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const row = getRow(canvasElement, 2)

    expect(canvas.getByText(i18next.t('resources:大和改二'))).toBeVisible()
    expect(within(row).getByText('12 / 98')).toBeVisible()
    expect(row.querySelector('.hp-progress .bp6-intent-red')).toBeInstanceOf(HTMLElement)
    expect(row.querySelector('.ship-aaci')).toBeNull()
    expect(row.querySelector('.ship-oasw')).toBeNull()

    const statusTags = row.querySelectorAll('.status-label .bp6-tag')
    expect(statusTags).toHaveLength(1)
    const statusTip = await hoverTooltip(statusTags[0], i18next.t('main:Resupply Needed'))
    expect(statusTip.textContent).toContain(i18next.t('main:Resupply Needed'))
    expect(statusTip.textContent).toContain(getEventShipTagDescription())

    // Fuel / ammo tooltips include the resupply penalty for a Lv.125 ship.
    const [fuelBar, ammoBar] = Array.from(row.querySelectorAll('.ship-fb-item'))
    const fuelTip = await hoverTooltip(fuelBar, /40 \/ 290/)
    expect(fuelTip.textContent).toContain('(-212)')
    const ammoTip = await hoverTooltip(ammoBar, /30 \/ 350/)
    expect(ammoTip.textContent).toContain('(-272)')

    // Five main slots plus a real damecon in the ex-slot.
    const containers = row.querySelectorAll('.ship-slot .slotitem-container')
    expect(containers).toHaveLength(6)
    expect(containers[5]?.getAttribute('data-onslot')).toBe('+')
    await hoverTooltip(containers[5], i18next.t('resources:応急修理要員'))

    await expectImagesLoaded(row)
  },
  render: (args) => (
    <Frame>
      <ShipRow {...args} />
    </Frame>
  ),
} satisfies Story

export const RepairingAndResupplyNeeded = {
  args: {
    shipId: 3,
  },
  parameters: {
    a11y: {
      // Production ship rows render icon-only progress bars and images without names/alt,
      // and muted status text below AA contrast. Tracked in poi#2750.
      test: 'todo',
    },
    portState: repairingState,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const row = getRow(canvasElement, 3)

    expect(canvas.getByText(i18next.t('resources:赤城改二'))).toBeVisible()
    expect(within(row).getByText('60 / 81')).toBeVisible()
    expect(row.querySelector('.ship-cond.poi-ship-cond-49')).toBeInstanceOf(HTMLElement)
    const hp = row.querySelector('.ship-hp')
    expect(hp).toBeInstanceOf(HTMLElement)
    if (!(hp instanceof HTMLElement)) throw new Error('ship HP was not rendered')
    expect(getComputedStyle(hp).opacity).toBe('0.4')

    const statusTags = row.querySelectorAll('.status-label .bp6-tag')
    expect(statusTags).toHaveLength(1)
    const statusTip = await hoverTooltip(statusTags[0], i18next.t('main:Repairing'))
    expect(statusTip.textContent).toContain(i18next.t('main:Repairing'))
    expect(statusTip.textContent).toContain(i18next.t('main:Resupply Needed'))

    // HP / cond share the production repair-time overlay while the ship is in dock.
    const repairTip = await hoverTooltip(row.querySelector('.ship-stat'), '01:30:00')
    expect(repairTip.textContent).toContain(i18next.t('main:Repair Time'))

    await expectImagesLoaded(row)
  },
  render: (args) => (
    <Frame>
      <ShipRow {...args} />
    </Frame>
  ),
} satisfies Story

export const WithShipTag = {
  args: {
    shipId: 5,
  },
  parameters: {
    a11y: {
      // Production ship rows render icon-only progress bars and images without names/alt,
      // and muted status text below AA contrast. Tracked in poi#2750.
      test: 'todo',
    },
    portState: shipTagState,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const row = getRow(canvasElement, 5)

    expect(canvas.getByText(i18next.t('resources:吹雪改二'))).toBeVisible()
    expect(within(row).getByText('16 / 31')).toBeVisible()
    expect(row.querySelector('.poi-ship-cond-30')).toBeInstanceOf(HTMLElement)

    const statusTags = row.querySelectorAll('.status-label .bp6-tag')
    expect(statusTags).toHaveLength(1)
    expect(getComputedStyle(statusTags[0]).color).toBe('rgb(18, 52, 86)')
    const tooltip = await hoverTooltip(statusTags[0], getEventShipTagDescription())
    expect(tooltip.textContent).toContain(getEventShipTagDescription())

    await expectImagesLoaded(row)
  },
  render: (args) => (
    <Frame>
      <ShipRow {...args} />
    </Frame>
  ),
} satisfies Story

export const FiveSlotsPlusExSlot = {
  args: {
    shipId: 4,
  },
  parameters: {
    a11y: {
      // Production ship rows render icon-only progress bars and images without names/alt,
      // and muted status text below AA contrast. Tracked in poi#2750.
      test: 'todo',
    },
    portState: fiveSlotsState,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const row = getRow(canvasElement, 4)

    expect(canvas.getByText(i18next.t('resources:夕張改二特'))).toBeVisible()
    expect(within(row).getByText('41 / 41')).toBeVisible()

    const containers = row.querySelectorAll('.ship-slot .slotitem-container')
    expect(containers).toHaveLength(6)
    for (const container of Array.from(containers).slice(0, 5)) {
      expect(container.classList.contains('without-onslot')).toBe(true)
    }
    expect(containers[5]?.getAttribute('data-onslot')).toBe('+')
    expect(containers[5]?.classList.contains('with-onslot')).toBe(true)

    await hoverTooltip(containers[5], i18next.t('resources:新型高温高圧缶'))
    await expectImagesLoaded(row)
  },
  render: (args) => (
    <Frame>
      <ShipRow {...args} />
    </Frame>
  ),
} satisfies Story

export const WithAvatarToggle = {
  parameters: {
    a11y: {
      // Production ship rows render icon-only progress bars and images without names/alt,
      // and muted status text below AA contrast. Tracked in poi#2750.
      test: 'todo',
    },
    portState: healthyState,
  },
  play: async ({ canvasElement }) => {
    const rows = Array.from(canvasElement.querySelectorAll<HTMLElement>('.ship-item'))
    expect(rows).toHaveLength(2)

    const [avatarRow, plainRow] = rows

    // Avatar mode is the compact layout: the name moves into the row tooltip.
    expect(avatarRow.querySelector('.ship-avatar')).toBeInstanceOf(HTMLImageElement)
    expect(avatarRow.querySelector('.ship-name')).toBeNull()
    expect(avatarRow.querySelector('.ship-exp')).toBeNull()
    const avatar = avatarRow.querySelector<HTMLImageElement>('.ship-avatar')
    expect(avatar?.src.startsWith('data:image/svg+xml')).toBe(true)
    await waitFor(() => expect(avatar?.naturalWidth).toBeGreaterThan(0))

    // Without the avatar the same row shows the name and exp columns again.
    expect(plainRow.querySelector('.ship-avatar')).toBeNull()
    expect(within(plainRow).getByText(i18next.t('resources:秋月改'))).toBeVisible()
    expect(within(plainRow).getByText(i18next.t('main:Lv', { level: 99 }))).toBeVisible()
    expect(plainRow.querySelector('.ship-exp')?.textContent).toBe(
      i18next.t('main:NextExp', { nextExp: 29011 }),
    )

    // The compact row's tooltip is the production replacement for the hidden
    // name / exp columns.
    const tooltip = await hoverTooltip(
      avatarRow.querySelector('.ship-basic'),
      i18next.t('resources:秋月改'),
    )
    expect(tooltip.textContent).toContain(i18next.t('main:Lv', { level: 99 }))
    expect(tooltip.textContent).toContain(i18next.t('main:TotalExp', { exp: 822489 }))
    expect(tooltip.textContent).toContain(i18next.t('main:NextExp', { nextExp: 29011 }))

    await expectImagesLoaded(avatarRow)
    await expectImagesLoaded(plainRow)
  },
  render: (args) => (
    <Frame>
      <ShipRow {...args} compact />
      <ShipRow {...args} compact enableAvatar={false} />
    </Frame>
  ),
} satisfies Story

export const FleetOverview = {
  parameters: {
    a11y: {
      // Production ship rows render icon-only progress bars and images without names/alt,
      // and muted status text below AA contrast. Tracked in poi#2750.
      test: 'todo',
    },
    portState: fleetOverviewState,
  },
  play: async ({ canvasElement }) => {
    const rows = canvasElement.querySelectorAll<HTMLElement>('.ship-item')
    expect(rows).toHaveLength(6)

    const avatars = canvasElement.querySelectorAll<HTMLImageElement>('img.ship-avatar')
    expect(avatars).toHaveLength(6)
    await expectImagesLoaded(canvasElement)

    // The compact avatar rows hide every name; the tooltip still exposes it.
    expect(canvasElement.querySelectorAll('.ship-name')).toHaveLength(0)
    const tooltip = await hoverTooltip(
      rows[5].querySelector('.ship-basic'),
      i18next.t('resources:伊19改'),
    )
    expect(tooltip.textContent).toContain(i18next.t('resources:伊19改'))
  },
  render: () => (
    <Frame>
      {[1, 2, 3, 4, 5, 6].map((shipId) => (
        <ShipRow key={shipId} shipId={shipId} enableAvatar compact />
      ))}
    </Frame>
  ),
} satisfies Story
