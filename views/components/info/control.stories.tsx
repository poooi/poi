import type { Meta, StoryObj } from '@storybook/react-vite'

import React from 'react'
import { expect, userEvent, waitFor } from 'storybook/test'
import { styled } from 'styled-components'
import { getStore } from 'views/create-store'
import i18next from 'views/env-parts/i18next'

import { createPresetPortState } from '../../../.storybook/fixtures/presets'
import { PoiControl } from './control'

// `poi-control` is a 120px flex item in the info bar, widening to 270px.
const Frame = styled.div`
  align-items: center;
  display: flex;
  height: 60px;
  width: 320px;
`

const meta = {
  component: PoiControl,
  parameters: {
    layout: 'centered',
    portState: createPresetPortState(),
  },
  title: 'Chrome/Control',
} satisfies Meta<typeof PoiControl>

export default meta

type Story = StoryObj<typeof meta>

const getButton = (canvasElement: HTMLElement, name: string): HTMLElement => {
  const button = canvasElement.querySelector(`[aria-label="${name}"]`)
  expect(button).toBeInstanceOf(HTMLElement)
  if (!(button instanceof HTMLElement)) throw new Error(`control button "${name}" not rendered`)
  return button
}

export const ToggleControls = {
  parameters: {
    a11y: {
      // The production toolbar's expand/collapse chevron is an icon-only Button
      // without a name (axe button-name). Legacy markup, left as-is.
      test: 'todo',
    },
  },
  play: async ({ canvasElement }) => {
    // Volume starts unmuted, so the button offers to mute.
    await userEvent.click(getButton(canvasElement, i18next.t('others:Volume off')))
    await waitFor(() => expect(getStore('config.poi.content.muted')).toBe(true))
    const muteButton = getButton(canvasElement, i18next.t('others:Volume on'))
    expect(muteButton.querySelector('[data-icon="volume-off"]')).not.toBeNull()

    await userEvent.click(muteButton)
    await waitFor(() => expect(getStore('config.poi.content.muted')).toBe(false))
    const unmuteButton = getButton(canvasElement, i18next.t('others:Volume off'))
    expect(unmuteButton.querySelector('[data-icon="volume-up"]')).not.toBeNull()

    // Panel locking toggles the editable flag the layout listens to.
    await userEvent.click(getButton(canvasElement, i18next.t('others:Unlock panel')))
    await waitFor(() => expect(getStore('config.poi.layout.editable')).toBe(true))
    const lockButton = getButton(canvasElement, i18next.t('others:Lock panel'))
    expect(lockButton.querySelector('[data-icon="unlock"]')).not.toBeNull()

    await userEvent.click(lockButton)
    await waitFor(() => expect(getStore('config.poi.layout.editable')).toBe(false))
    const unlockButton = getButton(canvasElement, i18next.t('others:Unlock panel'))
    expect(unlockButton.querySelector('[data-icon="lock"]')).not.toBeNull()

    // The chevron expands the toolbar.
    const buttons = canvasElement.querySelectorAll('poi-control button')
    const chevron = buttons[buttons.length - 1]
    expect(chevron).toBeInstanceOf(HTMLElement)
    if (!(chevron instanceof HTMLElement)) return
    await userEvent.click(chevron)
    expect(chevron.querySelector('[data-icon="chevron-left"]')).not.toBeNull()
  },
  render: () => (
    <Frame>
      <PoiControl />
    </Frame>
  ),
} satisfies Story

export const AlternateActions = {
  parameters: {
    a11y: {
      // Same production icon-only expand chevron as ToggleControls.
      test: 'todo',
    },
  },
  play: async ({ canvasElement }) => {
    const devTools = getButton(canvasElement, i18next.t('others:Developer Tools'))
    await userEvent.hover(devTools)

    // Hovering reveals the alternate action as a real button, labelled from the
    // control's translations, rather than hiding it behind right click.
    await waitFor(() => {
      expect(document.body.querySelector('.poi-control-alt-portal')).toBeInstanceOf(HTMLElement)
    })
    const alternate = document.body.querySelector(
      `[aria-label="${i18next.t('others:Game view developer tools')}"]`,
    )
    expect(alternate).toBeInstanceOf(HTMLElement)
    if (!(alternate instanceof HTMLElement)) return
    await userEvent.click(alternate)
    expect(alternate).toBeInstanceOf(HTMLElement)
  },
  render: () => (
    <Frame>
      <PoiControl />
    </Frame>
  ),
} satisfies Story
