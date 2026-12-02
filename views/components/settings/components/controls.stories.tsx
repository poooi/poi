import type { Meta, StoryObj } from '@storybook/react-vite'

import React from 'react'
import { expect, fireEvent, userEvent, waitFor, within } from 'storybook/test'
import { styled } from 'styled-components'
import { getStore } from 'views/create-store'
import { config } from 'views/env'

import { createPresetPortState } from '../../../../.storybook/fixtures/presets'
import { CheckboxLabelConfig as CheckboxConfigControl } from './checkbox'
import { FolderPickerConfig as FolderPickerConfigControl } from './folder-picker'
import { IntegerConfig as IntegerConfigControl } from './integer'
import { RadioConfig as RadioConfigControl } from './radio'
import { Section } from './section'
import { SwitchConfig as SwitchConfigControl } from './switch'
import { TextConfig as TextConfigControl } from './text'

const Stack = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
  width: 460px;
`

const ControlsGallery = () => (
  <Stack>
    <Section title="Checkbox">
      <CheckboxConfigControl
        configName="poi.appearance.textspacingcjk"
        defaultValue={true}
        label="Use CJK text spacing"
      />
    </Section>

    <Section title="Switch">
      <SwitchConfigControl
        configName="poi.notify.enabled"
        defaultValue={true}
        label="Enable notification"
      />
    </Section>

    <Section title="Radio">
      <RadioConfigControl
        configName="poi.appearance.theme"
        defaultValue="dark"
        availableVal={[
          { name: 'Dark', value: 'dark' },
          { name: 'Light', value: 'light' },
        ]}
      />
    </Section>

    <Section title="Integer">
      <IntegerConfigControl
        aria-label="Maximum cache size"
        clampValueOnBlur
        configName="poi.misc.cache.size"
        defaultValue={640}
        max={20480}
        min={0}
      />
    </Section>

    <Section title="Text">
      <TextConfigControl
        aria-label="Homepage"
        configName="poi.misc.homepage"
        defaultValue="https://play.games.dmm.com/game/kancolle"
      />
    </Section>

    <Section title="Folder picker">
      <FolderPickerConfigControl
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
        <SwitchConfigControl
          configName="poi.notify.enabled"
          defaultValue={true}
          disabled
          label="Disabled switch"
        />
        <CheckboxConfigControl
          configName="poi.appearance.textspacingcjk"
          defaultValue={true}
          label="Undecided checkbox"
          undecided
        />
      </Section>
      <Section title="Empty folder">
        <FolderPickerConfigControl
          configName="poi.misc.cache.path"
          defaultValue=""
          label="Cache folder"
          placeholder="No folder selected"
        />
      </Section>
    </Stack>
  ),
} satisfies Story

export const CheckboxConfig = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const checkbox = canvas.getByRole('checkbox', { name: 'Use CJK text spacing' })

    expect(checkbox).toBeChecked()
    expect(getStore('config.poi.appearance.textspacingcjk')).toBe(true)

    await userEvent.click(checkbox)
    await waitFor(() => expect(getStore('config.poi.appearance.textspacingcjk')).toBe(false))
    expect(checkbox).not.toBeChecked()

    await userEvent.click(checkbox)
    await waitFor(() => expect(getStore('config.poi.appearance.textspacingcjk')).toBe(true))
    expect(checkbox).toBeChecked()
  },
  render: () => (
    <Stack>
      <Section title="Checkbox">
        <CheckboxConfigControl
          configName="poi.appearance.textspacingcjk"
          defaultValue={true}
          label="Use CJK text spacing"
        />
      </Section>
    </Stack>
  ),
} satisfies Story

export const SwitchConfig = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const enabledSwitch = canvas.getByRole('checkbox', { name: 'Enable notification' })
    const disabledSwitch = canvas.getByRole('checkbox', { name: 'Disabled switch' })

    expect(enabledSwitch).toBeChecked()
    expect(getStore('config.poi.notify.enabled')).toBe(true)

    await userEvent.click(enabledSwitch)
    await waitFor(() => expect(getStore('config.poi.notify.enabled')).toBe(false))
    expect(enabledSwitch).not.toBeChecked()

    // The disabled control still renders its configured on state, but cannot be
    // toggled. A native disabled input does not deliver user clicks.
    expect(disabledSwitch).toBeChecked()
    expect(disabledSwitch).toBeDisabled()
    expect(getStore('config.poi.notify.others.enabled')).toBe(true)
  },
  render: () => (
    <Stack>
      <Section title="Switch">
        <SwitchConfigControl
          configName="poi.notify.enabled"
          defaultValue={true}
          label="Enable notification"
        />
        <SwitchConfigControl
          configName="poi.notify.others.enabled"
          defaultValue={true}
          disabled
          label="Disabled switch"
        />
      </Section>
    </Stack>
  ),
} satisfies Story

export const RadioConfig = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const dark = canvas.getByRole('radio', { name: 'Dark' })
    const light = canvas.getByRole('radio', { name: 'Light' })

    expect(dark).toBeChecked()
    expect(getStore('config.poi.appearance.theme')).toBe('dark')

    await userEvent.click(light)
    await waitFor(() => expect(getStore('config.poi.appearance.theme')).toBe('light'))
    expect(light).toBeChecked()
    expect(dark).not.toBeChecked()

    await userEvent.click(dark)
    await waitFor(() => expect(getStore('config.poi.appearance.theme')).toBe('dark'))
    expect(dark).toBeChecked()
  },
  render: () => (
    <Stack>
      <Section title="Radio">
        <RadioConfigControl
          configName="poi.appearance.theme"
          defaultValue="dark"
          availableVal={[
            { name: 'Dark', value: 'dark' },
            { name: 'Light', value: 'light' },
          ]}
        />
      </Section>
    </Stack>
  ),
} satisfies Story

export const IntegerConfig = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const input = canvas.getByRole('spinbutton', { name: 'Maximum cache size' })

    expect(input).toHaveValue('640')
    expect(input).toHaveAttribute('aria-valuemin', '0')
    expect(input).toHaveAttribute('aria-valuemax', '20480')
    expect(getStore('config.poi.misc.cache.size')).toBe(640)

    // A valid draft is written through the debounce while remaining editable.
    await userEvent.click(input)
    fireEvent.change(input, { target: { value: '512' } })
    await waitFor(() => expect(getStore('config.poi.misc.cache.size')).toBe(512))
    expect(input).toHaveValue('512')

    // An out-of-range draft stays editable but is never published. Blur clamps
    // it to the upper bound and writes only the clamped value.
    fireEvent.change(input, { target: { value: '99999' } })
    await waitFor(() => expect(input).toHaveValue('99999'))
    expect(getStore('config.poi.misc.cache.size')).toBe(512)
    await userEvent.tab()
    await waitFor(() => expect(getStore('config.poi.misc.cache.size')).toBe(20480))
    expect(input).toHaveValue('20480')

    // The lower bound behaves the same way.
    await userEvent.click(input)
    fireEvent.change(input, { target: { value: '-30' } })
    await waitFor(() => expect(input).toHaveValue('-30'))
    expect(getStore('config.poi.misc.cache.size')).toBe(20480)
    await userEvent.tab()
    await waitFor(() => expect(getStore('config.poi.misc.cache.size')).toBe(0))
    expect(input).toHaveValue('0')

    // Clearing the field never publishes a non-finite value; blur restores the
    // last valid one.
    await userEvent.click(input)
    fireEvent.change(input, { target: { value: '' } })
    await waitFor(() => expect(input).toHaveValue(''))
    expect(getStore('config.poi.misc.cache.size')).toBe(0)
    await userEvent.tab()
    await waitFor(() => expect(getStore('config.poi.misc.cache.size')).toBe(0))
    expect(input).toHaveValue('0')
  },
  render: () => (
    <Stack>
      <Section title="Integer">
        <IntegerConfigControl
          aria-label="Maximum cache size"
          clampValueOnBlur
          configName="poi.misc.cache.size"
          defaultValue={640}
          max={20480}
          min={0}
        />
      </Section>
    </Stack>
  ),
} satisfies Story

export const TextConfig = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const input = canvas.getByRole('textbox', { name: 'Homepage' })

    expect(input).toHaveValue('https://play.games.dmm.com/game/kancolle')
    expect(getStore('config.poi.misc.homepage')).toBe('https://play.games.dmm.com/game/kancolle')

    await userEvent.clear(input)
    await userEvent.type(input, 'https://example.com/game')
    await waitFor(() =>
      expect(getStore('config.poi.misc.homepage')).toBe('https://example.com/game'),
    )
    expect(input).toHaveValue('https://example.com/game')
  },
  render: () => (
    <Stack>
      <Section title="Text">
        <TextConfigControl
          aria-label="Homepage"
          configName="poi.misc.homepage"
          defaultValue="https://play.games.dmm.com/game/kancolle"
        />
      </Section>
    </Stack>
  ),
} satisfies Story

export const FolderPickerConfig = {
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
    const select = canvas.getByRole('button', { name: 'Select' })

    expect(canvas.getByText('No folder selected')).toBeVisible()
    expect(getStore('config.poi.misc.cache.path')).toBe('')

    await userEvent.click(select)
    await waitFor(() => expect(getStore('config.poi.misc.cache.path')).toBe('appdata/plugins'))
    expect(canvas.getByRole('button', { name: 'Change' })).toBeVisible()
    expect(canvas.getByText('appdata')).toBeVisible()
    expect(canvas.getByText('plugins')).toBeVisible()

    // Leave the production breadcrumb markup off the final accessibility pass.
    config.set('poi.misc.cache.path', '')
    await waitFor(() => expect(canvas.getByRole('button', { name: 'Select' })).toBeVisible())
  },
  render: () => (
    <Stack>
      <Section title="Folder picker">
        <FolderPickerConfigControl
          configName="poi.misc.cache.path"
          defaultValue=""
          label="Cache folder"
          placeholder="No folder selected"
        />
      </Section>
    </Stack>
  ),
} satisfies Story

export const SectionLayout = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    expect(canvas.getByRole('heading', { name: 'General' })).toBeVisible()
    expect(canvas.getByRole('heading', { name: 'Advanced' })).toBeVisible()
    expect(canvas.getByText('General section content.')).toBeVisible()
    expect(canvas.getByText('Advanced section content.')).toBeVisible()
    expect(canvas.getByText('Untitled section content.')).toBeVisible()
    expect(canvasElement.querySelectorAll('.bp6-card')).toHaveLength(3)
    expect(canvasElement.querySelectorAll('h3')).toHaveLength(2)
  },
  render: () => (
    <Stack>
      <Section title="General">
        <div>General section content.</div>
      </Section>
      <Section title="Advanced">
        <div>Advanced section content.</div>
      </Section>
      <Section>
        <div>Untitled section content.</div>
      </Section>
    </Stack>
  ),
} satisfies Story

const DismissibleIntegerSetting = () => {
  const [open, setOpen] = React.useState(true)
  return open ? (
    <IntegerConfigControl
      aria-label="Maximum cache size"
      configName="poi.misc.cache.size"
      max={20480}
      min={0}
      onKeyDown={(event) => {
        if (event.key === 'Escape') setOpen(false)
      }}
    />
  ) : (
    <button onClick={() => setOpen(true)} type="button">
      Reopen settings
    </button>
  )
}

export const IntegerConfigUnmount = {
  render: () => <DismissibleIntegerSetting />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const field = () => canvas.getByRole('spinbutton', { name: 'Maximum cache size' })
    const editAndClose = (value: string) => {
      const input = field()
      input.focus()
      fireEvent.change(input, { target: { value } })
      fireEvent.keyDown(input, { key: 'Escape' })
    }

    expect(field()).toHaveValue('640')
    editAndClose('512')
    expect(canvas.queryByRole('spinbutton')).toBeNull()
    expect(getStore('config.poi.misc.cache.size')).toBe(512)
    await userEvent.click(canvas.getByRole('button', { name: 'Reopen settings' }))
    expect(field()).toHaveValue('512')
    editAndClose('99999')
    expect(canvas.queryByRole('spinbutton')).toBeNull()
    expect(getStore('config.poi.misc.cache.size')).toBe(512)
  },
} satisfies Story
