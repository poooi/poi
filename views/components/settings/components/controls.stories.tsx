import type { Meta, StoryObj } from '@storybook/react-vite'

import React from 'react'
import { expect, fireEvent, userEvent, waitFor, within } from 'storybook/test'
import { styled } from 'styled-components'
import { getStore } from 'views/create-store'
import { config } from 'views/env'

import { createPresetPortState } from '../../../../.storybook/fixtures/presets'
import { CheckboxLabelConfig } from './checkbox'
import { FolderPickerConfig } from './folder-picker'
import { IntegerConfig } from './integer'
import { RadioConfig } from './radio'
import { Section } from './section'
import { SwitchConfig } from './switch'
import { TextConfig } from './text'

const Stack = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
  width: 460px;
`

const ControlsGallery = () => (
  <Stack>
    <Section title="Checkbox">
      <CheckboxLabelConfig
        configName="poi.appearance.textspacingcjk"
        defaultValue={true}
        label="Use CJK text spacing"
      />
    </Section>

    <Section title="Switch">
      <SwitchConfig
        configName="poi.notify.enabled"
        defaultValue={true}
        label="Enable notification"
      />
    </Section>

    <Section title="Radio">
      <RadioConfig
        configName="poi.appearance.theme"
        defaultValue="dark"
        availableVal={[
          { name: 'Dark', value: 'dark' },
          { name: 'Light', value: 'light' },
        ]}
      />
    </Section>

    <Section title="Integer">
      <IntegerConfig
        aria-label="Maximum cache size"
        clampValueOnBlur
        configName="poi.misc.cache.size"
        defaultValue={640}
        max={20480}
        min={0}
      />
    </Section>

    <Section title="Text">
      <TextConfig
        aria-label="Homepage"
        configName="poi.misc.homepage"
        defaultValue="https://play.games.dmm.com/game/kancolle"
      />
    </Section>

    <Section title="Folder picker">
      <FolderPickerConfig
        configName="poi.misc.cache.path"
        defaultValue="cache"
        label="Cache folder"
      />
    </Section>
  </Stack>
)

const meta = {
  parameters: {
    layout: 'centered',
    portState: createPresetPortState(),
  },
  title: 'Settings/Controls',
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

export const FormControls = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    const checkbox = canvas.getByRole('checkbox', { name: 'Use CJK text spacing' })
    expect(checkbox).toBeChecked()
    await userEvent.click(checkbox)
    await waitFor(() => expect(getStore('config.poi.appearance.textspacingcjk')).toBe(false))

    const notificationSwitch = canvas.getByRole('checkbox', { name: 'Enable notification' })
    expect(notificationSwitch).toBeChecked()
    await userEvent.click(notificationSwitch)
    await waitFor(() => expect(getStore('config.poi.notify.enabled')).toBe(false))

    await userEvent.click(canvas.getByRole('radio', { name: 'Light' }))
    await waitFor(() => expect(getStore('config.poi.appearance.theme')).toBe('light'))

    const cacheSize = canvas.getByRole('spinbutton', { name: 'Maximum cache size' })
    fireEvent.change(cacheSize, { target: { value: '512' } })
    await waitFor(() => expect(getStore('config.poi.misc.cache.size')).toBe(512))

    const homepage = canvas.getByRole('textbox', { name: 'Homepage' })
    await userEvent.clear(homepage)
    await userEvent.type(homepage, 'https://example.com/game')
    await waitFor(() =>
      expect(getStore('config.poi.misc.homepage')).toBe('https://example.com/game'),
    )

    await userEvent.click(canvas.getByRole('button', { name: 'Change' }))
    await waitFor(() => expect(getStore('config.poi.misc.cache.path')).toBe('appdata/plugins'))

    // Put the picker back into its empty state so axe sees the placeholder
    // instead of the production breadcrumb markup (li without a list parent).
    config.set('poi.misc.cache.path', '')
    await waitFor(() => expect(canvas.getByRole('button', { name: 'Select' })).toBeVisible())
  },
  render: () => <ControlsGallery />,
} satisfies Story

export const DisabledAndUnset = {
  parameters: {
    portState: createPresetPortState({
      config: {
        poi: {
          misc: {
            cache: {
              path: '',
            },
          },
        },
      },
    }),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    expect(canvas.getByRole('checkbox', { name: 'Disabled switch' })).toBeDisabled()
    expect(canvas.getByRole('checkbox', { name: 'Undecided checkbox' })).toBeDisabled()
    expect(canvas.getByText('No folder selected')).toBeVisible()
  },
  render: () => (
    <Stack>
      <Section title="Disabled">
        <SwitchConfig
          configName="poi.notify.enabled"
          defaultValue={true}
          disabled
          label="Disabled switch"
        />
        <CheckboxLabelConfig
          configName="poi.appearance.textspacingcjk"
          defaultValue={true}
          label="Undecided checkbox"
          undecided
        />
      </Section>
      <Section title="Empty folder">
        <FolderPickerConfig
          configName="poi.misc.cache.path"
          defaultValue=""
          label="Cache folder"
          placeholder="No folder selected"
        />
      </Section>
    </Stack>
  ),
} satisfies Story
