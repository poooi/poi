import type { Meta, StoryObj } from '@storybook/react-vite'

import React from 'react'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import { styled } from 'styled-components'
import i18next from 'views/env-parts/i18next'

import { createMockEquip, createMockOwnedEquip } from '../../../.storybook/fixtures/builders'
import { createPresetPortState } from '../../../.storybook/fixtures/presets'
import { eventShipTag, getEventShipTagDescription } from '../../../.storybook/fixtures/ship-tags'

// HP renders as separate "now" and " / max" spans inside `.ship-hp`
const hpText = (text: string) => (_content: string, element: Element | null) =>
  element?.classList.contains('ship-hp') === true && element.textContent === text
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
    tooltip = Array.from(document.body.querySelectorAll<HTMLElement>('.bp6-popover')).find(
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

// Hover the element a real cursor would hit at the target's centre. This keeps
// larger overlays from silently covering a field while userEvent.hover still
// dispatches directly onto the covered target.
const getHitTestedElement = async (
  target: Element | null,
  expectedSelector: string,
): Promise<HTMLElement> => {
  expect(target).toBeInstanceOf(HTMLElement)
  if (!(target instanceof HTMLElement)) throw new Error('hit-test target was not rendered')
  target.scrollIntoView({ block: 'center', inline: 'center' })

  const hitRef: { current: Element | null } = { current: null }
  await waitFor(() => {
    const rect = target.getBoundingClientRect()
    expect(rect.width).toBeGreaterThan(0)
    expect(rect.height).toBeGreaterThan(0)
    const x = rect.left + rect.width / 2
    const y = rect.top + rect.height / 2
    expect(x).toBeGreaterThanOrEqual(0)
    expect(y).toBeGreaterThanOrEqual(0)
    expect(x).toBeLessThanOrEqual(window.innerWidth)
    expect(y).toBeLessThanOrEqual(window.innerHeight)
    const hit = document.elementFromPoint(x, y)
    hitRef.current = hit
    expect(hit).toBeInstanceOf(HTMLElement)
    if (!(hit instanceof HTMLElement)) return
    expect(hit.closest(expectedSelector)).toBeInstanceOf(HTMLElement)
  })
  const hit = hitRef.current
  if (!(hit instanceof HTMLElement)) throw new Error('no element was hit-tested')
  return hit
}

const hoverHitTestedTooltip = async (
  target: Element | null,
  expectedSelector: string,
  matcher: TextMatch,
): Promise<HTMLElement> => {
  const hit = await getHitTestedElement(target, expectedSelector)
  return hoverTooltip(hit, matcher)
}

// Everything in the row but the slots opens the one ship card: a real cursor over any field
// lands on the card's hover zone.
const hoverShipCard = async (target: Element | null, matcher: TextMatch): Promise<HTMLElement> => {
  const tooltip = await hoverHitTestedTooltip(target, '.ship-card-zone', matcher)
  expect(tooltip.querySelector('.ship-info-card')).toBeInstanceOf(HTMLElement)
  return tooltip
}

export const HealthySparkled = {
  parameters: {
    portState: healthyState,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const row = getRow(canvasElement, 1)

    expect(canvas.getByText(i18next.t('resources:秋月改'))).toBeVisible()
    expect(within(row).getByText(hpText('37 / 37'))).toBeVisible()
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

    // HP, experience, morale, supply and skills all live in the one ship card, whichever
    // field the cursor is over.
    for (const field of ['.ship-hp', '.ship-exp', '.ship-cond', '.ship-fb']) {
      await hoverShipCard(row.querySelector(field), i18next.t('resources:秋月改'))
    }
    const card = await hoverShipCard(row.querySelector('.ship-hp'), i18next.t('main:HP'))
    const text = card.textContent ?? ''
    expect(text).toContain('37 / 37')
    expect(text).toContain(i18next.t('main:Lv', { level: 99 }))
    expect(text).toContain(i18next.t('main:TotalExp', { exp: 822489 }))
    expect(text).toContain(i18next.t('main:NextExp', { nextExp: 29011 }))
    expect(text).toContain(i18next.t('main:Morale'))
    expect(text).toContain('20 / 20')
    expect(text).toContain(i18next.t('main:AACIType', { count: 1 }))
    expect(text).toContain(i18next.t('main:OASW Eligible', { asw: 105 }))
    expect(text).not.toContain(i18next.t('main:Repair Time'))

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
    portState: heavyDamageState,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const row = getRow(canvasElement, 2)

    expect(canvas.getByText(i18next.t('resources:大和改二'))).toBeVisible()
    expect(within(row).getByText(hpText('12 / 98'))).toBeVisible()
    expect(row.querySelector('.hp-progress .hp-bar-red')).toBeInstanceOf(HTMLElement)
    expect(row.querySelector('.ship-aaci')).toBeNull()
    expect(row.querySelector('.ship-oasw')).toBeNull()

    const statusTags = row.querySelectorAll('.status-label .bp6-tag')
    expect(statusTags).toHaveLength(1)
    // the tag is an icon; the card puts every label into words
    const card = await hoverShipCard(statusTags[0], i18next.t('main:Resupply Needed'))
    const text = card.textContent ?? ''
    expect(text).toContain(getEventShipTagDescription())
    expect(text).toContain('12 / 98')
    expect(text).not.toContain(i18next.t('main:Repair Time'))

    // Fuel / ammo include the resupply penalty for a Lv.125 ship.
    expect(text).toContain('40 / 290 (-212)')
    expect(text).toContain('30 / 350 (-272)')

    // Five main slots plus a real damecon in the ex-slot.
    const containers = row.querySelectorAll('.ship-slot .slotitem-container')
    expect(containers).toHaveLength(6)
    expect(containers[5]?.classList.contains('exslot')).toBe(true)
    // the slots sit outside the ship card's zone and keep their own equipment card
    await hoverHitTestedTooltip(
      containers[5],
      '.slotitem-container',
      i18next.t('resources:応急修理要員'),
    )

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
    portState: repairingState,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const row = getRow(canvasElement, 3)

    expect(canvas.getByText(i18next.t('resources:赤城改二'))).toBeVisible()
    expect(within(row).getByText(hpText('60 / 81'))).toBeVisible()
    expect(row.querySelector('.ship-cond.poi-ship-cond-49')).toBeInstanceOf(HTMLElement)
    const hp = row.querySelector('.ship-hp')
    expect(hp).toBeInstanceOf(HTMLElement)
    if (!(hp instanceof HTMLElement)) throw new Error('ship HP was not rendered')
    expect(getComputedStyle(hp).opacity).toBe('0.4')

    const statusTags = row.querySelectorAll('.status-label .bp6-tag')
    expect(statusTags).toHaveLength(1)
    // The repair time is shown once, in the card, beside HP and morale.
    const card = await hoverShipCard(row.querySelector('.hp-progress'), '01:30:00')
    const text = card.textContent ?? ''
    expect(text).toContain(i18next.t('main:Repairing'))
    expect(text).toContain(i18next.t('main:Resupply Needed'))
    expect(text).toContain('60 / 81')
    expect(text).toContain(i18next.t('main:Repair Time'))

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
    portState: shipTagState,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const row = getRow(canvasElement, 5)

    expect(canvas.getByText(i18next.t('resources:吹雪改二'))).toBeVisible()
    expect(within(row).getByText(hpText('16 / 31'))).toBeVisible()
    expect(row.querySelector('.poi-ship-cond-30')).toBeInstanceOf(HTMLElement)

    const statusTags = row.querySelectorAll('.status-label .bp6-tag')
    expect(statusTags).toHaveLength(1)
    expect(getComputedStyle(statusTags[0]).color).toBe('rgb(18, 52, 86)')
    await hoverShipCard(statusTags[0], getEventShipTagDescription())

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
    portState: fiveSlotsState,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const row = getRow(canvasElement, 4)

    expect(canvas.getByText(i18next.t('resources:夕張改二特'))).toBeVisible()
    expect(within(row).getByText(hpText('41 / 41'))).toBeVisible()

    const containers = row.querySelectorAll('.ship-slot .slotitem-container')
    expect(containers).toHaveLength(6)
    for (const container of Array.from(containers).slice(0, 5)) {
      expect(container.classList.contains('without-onslot')).toBe(true)
    }
    expect(containers[5]?.classList.contains('exslot')).toBe(true)
    expect(containers[5]?.classList.contains('without-onslot')).toBe(true)

    await hoverHitTestedTooltip(
      containers[5],
      '.slotitem-container',
      i18next.t('resources:新型高温高圧缶'),
    )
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
    portState: healthyState,
  },
  play: async ({ canvasElement }) => {
    const rows = Array.from(canvasElement.querySelectorAll<HTMLElement>('.ship-item'))
    expect(rows).toHaveLength(2)

    const [avatarRow, plainRow] = rows

    // Avatar mode is the compact layout: the name moves into the ship card.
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

    // The ship card replaces the hidden name / exp columns.
    const tooltip = await hoverShipCard(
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

/**
 * Plugins can add game-name translations after the row has rendered. The row is
 * compiled by React Compiler, so it must see a new `t` to drop the cached name.
 */
export const LateTranslation = {
  args: { enableAvatar: false },
  parameters: {
    portState: healthyState,
  },
  play: async ({ canvasElement }) => {
    const row = getRow(canvasElement, 1)
    const { language } = i18next
    const previous = structuredClone(i18next.getResourceBundle(language, 'resources') ?? null)
    expect(within(row).queryByText('Late Akizuki')).toBeNull()

    i18next.addResourceBundle(language, 'resources', { 秋月改: 'Late Akizuki' }, true, true)
    try {
      expect(await within(row).findByText('Late Akizuki')).toBeVisible()
    } finally {
      i18next.removeResourceBundle(language, 'resources')
      if (previous) i18next.addResourceBundle(language, 'resources', previous, true, true)
    }
  },
  render: (args) => (
    <Frame>
      <ShipRow {...args} />
    </Frame>
  ),
} satisfies Story

/**
 * Stat labels in the equipment tooltip come from a helper outside the compiled
 * component and must follow a language switch too.
 */
export const LanguageSwitchWithTooltipOpen = {
  play: async ({ canvasElement }) => {
    const row = getRow(canvasElement, 1)
    const { language } = i18next
    const label = () => i18next.t('data:Firepower')

    try {
      // Chinese and Japanese share this label, so always start from English.
      await i18next.changeLanguage('en-US')
      const before = label()
      const slot = row.querySelector('.ship-slot .slotitem-container')
      const tooltip = await hoverTooltip(slot, before)

      await i18next.changeLanguage('zh-CN')
      expect(label()).not.toBe(before)
      await waitFor(() => expect(tooltip.textContent).toContain(label()))
      expect(tooltip.textContent).not.toContain(before)
    } finally {
      await i18next.changeLanguage(language)
    }
  },
  render: (args) => (
    <Frame>
      <ShipRow {...args} />
    </Frame>
  ),
} satisfies Story

export const FleetOverview = {
  parameters: {
    portState: fleetOverviewState,
  },
  play: async ({ canvasElement }) => {
    const rows = canvasElement.querySelectorAll<HTMLElement>('.ship-item')
    expect(rows).toHaveLength(6)

    const avatars = canvasElement.querySelectorAll<HTMLImageElement>('img.ship-avatar')
    expect(avatars).toHaveLength(6)
    await expectImagesLoaded(canvasElement)

    // The compact avatar rows hide every name; the ship card still shows it.
    expect(canvasElement.querySelectorAll('.ship-name')).toHaveLength(0)
    const tooltip = await hoverShipCard(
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
