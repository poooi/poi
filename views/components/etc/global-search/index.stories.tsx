import type { Meta, StoryObj } from '@storybook/react-vite'

import React from 'react'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import { styled } from 'styled-components'
import {
  pluginRowAnchor,
  SETTINGS_TAB_PLUGINS,
  subscribeSettingsPage,
  type SettingsPageRequest,
} from 'views/components/settings/navigation'
import { config } from 'views/env'
import i18next from 'views/env-parts/i18next'

import { createMockPlugin } from '../../../../.storybook/fixtures/builders'
import { createPresetPortState } from '../../../../.storybook/fixtures/presets'
import { openGlobalSearch, type SearchMode } from './event'
import { GlobalSearch } from './index'

// The backdrop is absolutely positioned inside the poi-app area, so the story
// has to supply that area rather than let it escape the preview frame.
const Frame = styled.div`
  height: 560px;
  overflow: hidden;
  position: relative;
  width: 760px;
`

/** Name of a ship or equipment as poi renders it, including game translations. */
const resourceName = (name: string) => i18next.t(`resources:${name}`, { keySeparator: 'chiba' })

/** How many rows the active roster says it is showing. */
const shownCount = (count: number) => i18next.t('main:{{count}} shown', { count })

const searchInputPlaceholder = () => i18next.t('main:Search by name, reading or romaji')

/**
 * Runs `run` with one of the translator plugin's ship-name bundles installed.
 * The bundles normally come from poi-plugin-translator, which Storybook does not
 * load. `getResourceBundle` returns the live store object, so snapshot it first
 * and restore that exact snapshot afterwards instead of deleting a namespace
 * that may already hold translator names or entries added by another story.
 */
const withShipNames = async (
  language: string,
  names: Record<string, string>,
  run: () => Promise<void>,
): Promise<void> => {
  const namespace = 'resources'
  const previous = i18next.getResourceBundle(language, namespace)
  const snapshot = previous == null ? null : structuredClone(previous)

  i18next.addResourceBundle(language, namespace, names, true, true)
  try {
    await run()
  } finally {
    i18next.removeResourceBundle(language, namespace)
    if (snapshot != null) {
      i18next.addResourceBundle(language, namespace, snapshot, true, true)
    }
  }
}

const getBackdrop = (canvasElement: HTMLElement) =>
  canvasElement.querySelector('.global-search-backdrop')

/** The row Enter would activate, once arrow-key navigation has highlighted one. */
const getActiveResult = (canvasElement: HTMLElement): HTMLElement | null =>
  getBackdrop(canvasElement)?.querySelector<HTMLElement>('[data-global-search-active="true"]') ??
  null

const openSearch = async (
  canvasElement: HTMLElement,
  mode: SearchMode,
): Promise<HTMLInputElement> => {
  openGlobalSearch(mode)
  await waitFor(() => expect(getBackdrop(canvasElement)).toBeInstanceOf(HTMLElement))
  const input = getBackdrop(canvasElement)?.querySelector('input')
  expect(input).toBeInstanceOf(HTMLInputElement)
  if (!(input instanceof HTMLInputElement)) throw new Error('global search input not rendered')
  await waitFor(() => expect(document.activeElement).toBe(input))
  // The panel reveals with an opacity animation; wait for it to finish so the
  // first assertion sees the settled UI instead of a transparent panel.
  await waitFor(() => expect(getBackdrop(canvasElement)).toBeVisible())
  return input
}

const waitForClosed = async (canvasElement: HTMLElement): Promise<void> =>
  waitFor(() => expect(getBackdrop(canvasElement)).toBeNull())

const meta = {
  parameters: {
    layout: 'centered',
    portState: createPresetPortState(),
  },
  title: 'Chrome/GlobalSearch',
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

/**
 * Opening the panel with no query is the roster's default view: every ship in
 * the port, with the search box focused and ready for input.
 */
export const OpenEmptyQuery = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const input = await openSearch(canvasElement, 'ship')

    expect(input.value).toBe('')
    expect(canvas.getByPlaceholderText(searchInputPlaceholder())).toBe(input)
    expect(
      canvas.getByRole('radio', { name: i18next.t('main:Ships') }).getAttribute('aria-checked'),
    ).toBe('true')
    expect(canvas.getByText(shownCount(6))).toBeVisible()
    expect(canvas.getByText(resourceName('秋月改'))).toBeVisible()
    expect(canvas.getByText(resourceName('大和改二'))).toBeVisible()
    expect(canvas.queryByText(i18next.t('main:No matching entry'))).toBeNull()
  },
  render: () => (
    <Frame>
      <GlobalSearch />
    </Frame>
  ),
} satisfies Story

/**
 * Ship lookup accepts the game's own name, its reading in either kana script or
 * romaji, and the translator plugin's names in Chinese whatever poi displays.
 * The Chinese leg seeds that bundle because the plugin is not part of the
 * Storybook setup, then restores it and ends on a kanji lookup.
 */
export const SearchShipByName = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const input = await openSearch(canvasElement, 'ship')

    await userEvent.type(input, '秋月')
    expect(await canvas.findByText(resourceName('秋月改'))).toBeVisible()
    expect(canvas.getByText(shownCount(1))).toBeVisible()

    await userEvent.clear(input)
    await userEvent.type(input, 'あきづき')
    expect(await canvas.findByText(resourceName('秋月改'))).toBeVisible()
    expect(canvas.getByText(shownCount(1))).toBeVisible()

    await userEvent.clear(input)
    await userEvent.type(input, 'アキヅキ')
    expect(await canvas.findByText(resourceName('秋月改'))).toBeVisible()
    expect(canvas.getByText(shownCount(1))).toBeVisible()

    // Romaji is read off the reading, so it needs no translated names.
    await userEvent.clear(input)
    await userEvent.type(input, 'akizuki')
    expect(await canvas.findByText(resourceName('秋月改'))).toBeVisible()
    expect(canvas.getByText(shownCount(1))).toBeVisible()

    // The reading of the remodel suffix needs the base form in the master data,
    // which this fixture leaves out, so that case lives in ship-match.spec.ts.

    // poi-plugin-translator supplies the Chinese names in `resources`. Seed the
    // simplified bundle for this leg, then restore whatever bundle was there
    // before so the story does not affect other stories.
    await withShipNames('zh-CN', { 夕張改二特: '夕张改二特' }, async () => {
      await userEvent.clear(input)
      await userEvent.type(input, '夕张')
      expect(await canvas.findByText(resourceName('夕張改二特'))).toBeVisible()
      expect(canvas.getByText(shownCount(1))).toBeVisible()
    })

    // Korean names are matched the same way, whatever poi displays.
    await withShipNames('ko-KR', { 夕張改二特: '유바리 개2 특' }, async () => {
      await userEvent.clear(input)
      await userEvent.type(input, '유바리')
      expect(await canvas.findByText(resourceName('夕張改二特'))).toBeVisible()
      expect(canvas.getByText(shownCount(1))).toBeVisible()
    })

    // End on a lookup that does not depend on the seeded translator bundle, so
    // the story's resting state remains meaningful when opened on its own.
    await userEvent.clear(input)
    await userEvent.type(input, '秋月')
    expect(await canvas.findByText(resourceName('秋月改'))).toBeVisible()
    expect(canvas.getByText(shownCount(1))).toBeVisible()
  },
  render: () => (
    <Frame>
      <GlobalSearch />
    </Frame>
  ),
} satisfies Story

/** Equipment lookup filters the inventory and reports where each item is. */
export const SearchEquipByName = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const input = await openSearch(canvasElement, 'ship')

    // A query written for ships rarely means anything for equipment, so
    // switching rosters clears the search box (production behavior).
    await userEvent.type(input, '大和')
    expect(await canvas.findByText(resourceName('大和改二'))).toBeVisible()
    await userEvent.click(canvas.getByRole('radio', { name: i18next.t('main:Equip') }))
    await waitFor(() => expect(input.value).toBe(''))
    expect(
      canvas.getByRole('radio', { name: i18next.t('main:Equip') }).getAttribute('aria-checked'),
    ).toBe('true')

    await userEvent.type(input, '村田')
    expect(
      await canvas.findByText(resourceName('天山一二型(村田隊)'), { exact: false }),
    ).toBeVisible()
    expect(canvas.getByText(shownCount(1))).toBeVisible()
    // The owned bomber is mounted on 赤城改二; the row says so instead of
    // claiming it is in stock.
    expect(canvas.getByText(resourceName('赤城改二'))).toBeVisible()
    expect(canvas.queryByText(i18next.t('main:In stock'))).toBeNull()

    // Equipment is matched in the translator's other languages too, as ships are.
    await withShipNames('zh-CN', { '天山一二型(村田隊)': '天山12型(村田队)' }, async () => {
      await userEvent.clear(input)
      await userEvent.type(input, '村田队')
      expect(
        await canvas.findByText(resourceName('天山一二型(村田隊)'), { exact: false }),
      ).toBeVisible()
      expect(canvas.getByText(shownCount(1))).toBeVisible()
    })
  },
  render: () => (
    <Frame>
      <GlobalSearch />
    </Frame>
  ),
} satisfies Story

/** A query that matches nothing shows the empty state, and clearing restores. */
export const NoMatchResult = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const input = await openSearch(canvasElement, 'ship')

    await userEvent.type(input, 'zzzz')
    expect(await canvas.findByText(i18next.t('main:No matching entry'))).toBeVisible()
    expect(canvas.getByText(shownCount(0))).toBeVisible()

    await userEvent.clear(input)
    await waitFor(() => expect(canvas.queryByText(i18next.t('main:No matching entry'))).toBeNull())
    expect(canvas.getByText(shownCount(6))).toBeVisible()
  },
  render: () => (
    <Frame>
      <GlobalSearch />
    </Frame>
  ),
} satisfies Story

/**
 * The configured shortcut (CmdOrCtrl+F) opens the panel, the same shortcut
 * closes it, and Escape dismisses it from the focused search box. Arrow keys
 * highlight a result with the caret still in the search box, Enter runs that
 * row's existing equipment lookup, and IME composition keeps its own keys.
 */
export const KeyboardNavigation = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const shortcut = '{Control>}f{/Control}'

    await userEvent.keyboard(shortcut)
    await waitFor(() => expect(getBackdrop(canvasElement)).toBeInstanceOf(HTMLElement))
    const firstInput = getBackdrop(canvasElement)?.querySelector('input')
    expect(firstInput).toBeInstanceOf(HTMLInputElement)
    if (!(firstInput instanceof HTMLInputElement)) {
      throw new Error('global search input not rendered')
    }
    await waitFor(() => expect(document.activeElement).toBe(firstInput))

    await userEvent.keyboard(shortcut)
    await waitForClosed(canvasElement)

    await userEvent.keyboard(shortcut)
    await waitFor(() => expect(getBackdrop(canvasElement)).toBeInstanceOf(HTMLElement))
    const input = getBackdrop(canvasElement)?.querySelector('input')
    expect(input).toBeInstanceOf(HTMLInputElement)
    if (!(input instanceof HTMLInputElement)) throw new Error('global search input not rendered')
    await waitFor(() => expect(document.activeElement).toBe(input))
    expect(getActiveResult(canvasElement)).toBeNull()

    // A candidate window owns ArrowDown, so the list must not move underneath
    // the text being composed.
    input.dispatchEvent(
      new KeyboardEvent('keydown', {
        bubbles: true,
        cancelable: true,
        isComposing: true,
        key: 'ArrowDown',
      }),
    )
    expect(getActiveResult(canvasElement)).toBeNull()

    await userEvent.keyboard('{ArrowDown}')
    await waitFor(() => expect(getActiveResult(canvasElement)).toBeInstanceOf(HTMLElement))
    expect(getActiveResult(canvasElement)?.textContent).toContain(resourceName('大和改二'))
    const highlightedRow = getActiveResult(canvasElement)
    if (!(highlightedRow instanceof HTMLElement)) throw new Error('no highlighted search result')
    await waitFor(() => {
      expect(getComputedStyle(highlightedRow).backgroundColor).not.toBe('rgba(0, 0, 0, 0)')
    })

    // The same guard applies to the Enter that would otherwise confirm an IME
    // candidate as a selection.
    input.dispatchEvent(
      new KeyboardEvent('keydown', {
        bubbles: true,
        cancelable: true,
        isComposing: true,
        key: 'Enter',
      }),
    )
    expect(getBackdrop(canvasElement)).toBeInstanceOf(HTMLElement)
    expect(getActiveResult(canvasElement)?.textContent).toContain(resourceName('大和改二'))

    await userEvent.keyboard('{ArrowDown}')
    await waitFor(() =>
      expect(getActiveResult(canvasElement)?.textContent).toContain(resourceName('赤城改二')),
    )

    // Editing the query changes the result set; the highlight follows the row,
    // so a row filtered out leaves nothing selected rather than a stale index.
    await userEvent.type(input, '大和')
    expect(await canvas.findByText(shownCount(1))).toBeVisible()
    expect(getActiveResult(canvasElement)).toBeNull()

    await userEvent.keyboard('{ArrowDown}')
    await waitFor(() =>
      expect(getActiveResult(canvasElement)?.textContent).toContain(resourceName('大和改二')),
    )
    await userEvent.keyboard('{Enter}')

    await waitFor(() => {
      expect(
        canvas.getByText(
          i18next.t('main:Equippable by {{name}}', { name: resourceName('大和改二') }),
        ),
      ).toBeVisible()
    })
    // Yamato Kai Ni has five normal slots and no reinforcement expansion.
    expect(canvas.getByRole('radio', { name: '5' })).toBeInstanceOf(HTMLElement)
    expect(canvas.queryByRole('radio', { name: i18next.t('main:Ex') })).toBeNull()

    await userEvent.keyboard('{Escape}')
    await waitForClosed(canvasElement)

    // With no rows there is nothing to highlight, and Enter/ArrowDown must not
    // dismiss the panel or open a scoped search from a stale selection.
    await userEvent.keyboard(shortcut)
    await waitFor(() => expect(getBackdrop(canvasElement)).toBeInstanceOf(HTMLElement))
    const emptyInput = getBackdrop(canvasElement)?.querySelector('input')
    expect(emptyInput).toBeInstanceOf(HTMLInputElement)
    if (!(emptyInput instanceof HTMLInputElement))
      throw new Error('global search input not rendered')
    await waitFor(() => expect(document.activeElement).toBe(emptyInput))

    await userEvent.type(emptyInput, 'zzzz')
    expect(await canvas.findByText(i18next.t('main:No matching entry'))).toBeVisible()
    await userEvent.keyboard('{ArrowDown}')
    expect(getActiveResult(canvasElement)).toBeNull()
    await userEvent.keyboard('{Enter}')
    expect(getBackdrop(canvasElement)).toBeInstanceOf(HTMLElement)
    expect(canvas.getByText(i18next.t('main:No matching entry'))).toBeVisible()

    await userEvent.keyboard('{Escape}')
    await waitForClosed(canvasElement)
  },
  render: () => (
    <Frame>
      <GlobalSearch />
    </Frame>
  ),
} satisfies Story

/**
 * Kept from the earlier pass: a ship result can scope the equipment roster to
 * that ship, which is the entry point from the ship tiles' context menu.
 */
export const ScopedEquipmentSearch = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await openSearch(canvasElement, 'ship')

    await userEvent.type(canvas.getByPlaceholderText(searchInputPlaceholder()), '大和')
    const resultName = await canvas.findByText(resourceName('大和改二'))
    const tile = resultName.parentElement
    const resultRow = tile?.parentElement
    expect(resultRow).toBeInstanceOf(HTMLElement)
    if (!(resultRow instanceof HTMLElement)) return

    const searchEquips = resultRow.querySelector('button')
    expect(searchEquips).toBeInstanceOf(HTMLElement)
    if (!(searchEquips instanceof HTMLElement)) return
    await userEvent.click(searchEquips)

    await waitFor(() => {
      expect(
        canvas.getByText(
          i18next.t('main:Equippable by {{name}}', { name: resourceName('大和改二') }),
        ),
      ).toBeVisible()
    })
    expect(
      canvas.getByRole('radio', { name: i18next.t('main:Any slot') }).getAttribute('aria-checked'),
    ).toBe('true')
    // Yamato Kai Ni has five normal slots and no reinforcement expansion.
    expect(canvas.getByRole('radio', { name: '5' })).toBeInstanceOf(HTMLElement)
    expect(canvas.queryByRole('radio', { name: i18next.t('main:Ex') })).toBeNull()
  },
  render: () => (
    <Frame>
      <GlobalSearch />
    </Frame>
  ),
} satisfies Story

const installTranslatorHint = () =>
  i18next.t('main:Install the Translator plugin to search by English, Chinese or Korean names')

const translatorPortState = (enabled: boolean) =>
  createPresetPortState({
    plugins: [
      createMockPlugin({
        author: 'KochiyaOcean',
        displayName: 'Translator',
        enabled,
        id: 'resources',
        packageName: 'poi-plugin-translator',
      }),
    ],
  })

/**
 * Without poi-plugin-translator, a hint offers the plugin for searching in
 * English, Chinese or Korean. Its button closes the search and asks the
 * settings view for the plugins page, scrolled to the translator's row.
 */
export const TranslatorHintShowsPlugin = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await openSearch(canvasElement, 'ship')
    expect(canvas.getByText(installTranslatorHint())).toBeVisible()

    const requests: SettingsPageRequest[] = []
    const unsubscribe = subscribeSettingsPage((request) => requests.push(request))
    try {
      await userEvent.click(canvas.getByRole('button', { name: i18next.t('main:Show in plugins') }))
      await waitForClosed(canvasElement)
      expect(requests).toEqual([
        { tabId: SETTINGS_TAB_PLUGINS, anchor: pluginRowAnchor('poi-plugin-translator') },
      ])
    } finally {
      unsubscribe()
    }
  },
  render: () => (
    <Frame>
      <GlobalSearch />
    </Frame>
  ),
} satisfies Story

/** Dismissing the hint is stored in config, so it stays away on later opens. */
export const TranslatorHintDismiss = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await openSearch(canvasElement, 'equip')
    expect(canvas.getByText(installTranslatorHint())).toBeVisible()

    const hint = canvasElement.querySelector('.global-search-translator-hint')
    const dismiss = hint?.querySelectorAll('button')[1]
    expect(dismiss).toBeInstanceOf(HTMLElement)
    if (!(dismiss instanceof HTMLElement)) return
    await userEvent.click(dismiss)

    await waitFor(() => expect(config.get('poi.misc.translatorSearchHintDismissed')).toBe(true))
    await waitFor(() => expect(canvas.queryByText(installTranslatorHint())).toBeNull())
  },
  render: () => (
    <Frame>
      <GlobalSearch />
    </Frame>
  ),
} satisfies Story

/**
 * An installed translator shows no hint, even switched off: poi loads its name
 * files either way, so search already has the translations.
 */
export const TranslatorHintHiddenWhenInstalled = {
  parameters: { portState: translatorPortState(false) },
  play: async ({ canvasElement }) => {
    await openSearch(canvasElement, 'ship')
    expect(canvasElement.querySelector('.global-search-translator-hint')).toBeNull()
  },
  render: () => (
    <Frame>
      <GlobalSearch />
    </Frame>
  ),
} satisfies Story

/**
 * The reverse of the scoped equipment search: an equipment row's 🔍 lists the
 * roster ships that can carry that item, and Enter on a highlighted equipment
 * row does the same.
 */
export const ScopedShipSearch = {
  parameters: {
    // The fixture master data carries no equipment rules; give fleet carriers
    // (stype 11) carrier fighters (type 6), and no ship a per-ship override.
    portState: createPresetPortState({
      const: {
        $equipShip: {},
        $shipTypes: { 11: { api_equip_type: { 6: 1 } } },
      },
    }),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const fighter = '零式艦戦53型(岩本隊)'
    const scopeText = () =>
      i18next.t('main:Ships that can equip {{name}}', { name: resourceName(fighter) })
    const input = await openSearch(canvasElement, 'equip')

    await userEvent.type(input, '岩本')
    const [firstName] = await canvas.findAllByText(resourceName(fighter), { exact: false })
    // The level shown on the row goes into the scope bar too.
    const level = firstName?.textContent?.match(/★\+\d+/)?.[0]
    expect(level).toBeDefined()
    const row = firstName?.parentElement
    const searchShips = row?.querySelector('button')
    expect(searchShips).toBeInstanceOf(HTMLElement)
    if (!(searchShips instanceof HTMLElement)) return
    await userEvent.click(searchShips)

    // Only the carrier in the fixture roster takes a carrier fighter.
    await waitFor(() =>
      expect(canvas.getByText(scopeText(), { exact: false }).textContent).toBe(
        `${scopeText()} ${level}`,
      ),
    )
    expect(
      canvas.getByRole('radio', { name: i18next.t('main:Ships') }).getAttribute('aria-checked'),
    ).toBe('true')
    expect(input.value).toBe('')
    expect(canvas.getByText(resourceName('赤城改二'))).toBeVisible()
    expect(canvas.queryByText(resourceName('大和改二'))).toBeNull()
    expect(canvas.getByText(shownCount(1))).toBeVisible()

    // No ex-slot takes a carrier fighter.
    await userEvent.click(canvas.getByRole('radio', { name: i18next.t('main:Ex') }))
    expect(await canvas.findByText(i18next.t('main:No matching entry'))).toBeVisible()

    // Clearing the scope brings the whole roster back.
    await userEvent.click(canvas.getByRole('button', { name: i18next.t('main:Clear') }))
    expect(await canvas.findByText(resourceName('大和改二'))).toBeVisible()
    expect(canvas.queryByText(scopeText(), { exact: false })).toBeNull()

    // Enter on a highlighted equipment row runs the same search.
    await userEvent.click(canvas.getByRole('radio', { name: i18next.t('main:Equip') }))
    await userEvent.type(input, '岩本')
    await canvas.findAllByText(resourceName(fighter), { exact: false })
    await userEvent.keyboard('{ArrowDown}')
    await waitFor(() => expect(getActiveResult(canvasElement)).toBeInstanceOf(HTMLElement))
    await userEvent.keyboard('{Enter}')
    await waitFor(() => expect(canvas.getByText(scopeText(), { exact: false })).toBeVisible())
    expect(canvas.getByText(resourceName('赤城改二'))).toBeVisible()
  },
  render: () => (
    <Frame>
      <GlobalSearch />
    </Frame>
  ),
} satisfies Story

/** Captions follow a language switch while the panel stays open. */
export const LanguageSwitchWhileOpen = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const caption = () => i18next.t('main:全艦艇', { defaultValue: '全艦艇' })
    const { language } = i18next
    await openSearch(canvasElement, 'ship')
    const before = caption()
    expect(canvas.getByRole('button', { name: before })).toBeVisible()

    try {
      await i18next.changeLanguage(language === 'zh-CN' ? 'en-US' : 'zh-CN')
      expect(caption()).not.toBe(before)
      expect(await canvas.findByRole('button', { name: caption() })).toBeVisible()
      expect(canvas.queryByRole('button', { name: before })).toBeNull()
    } finally {
      await i18next.changeLanguage(language)
    }
  },
  render: () => (
    <Frame>
      <GlobalSearch />
    </Frame>
  ),
} satisfies Story
