import type { Meta, StoryObj } from '@storybook/react-vite'

import { Button, Position, Tooltip } from '@blueprintjs/core'
import React from 'react'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import i18next from 'views/env-parts/i18next'

import ContextButtonTooltip from './context-button-tooltip'

const meta = {
  parameters: {
    layout: 'centered',
  },
  title: 'Foundation/ContextButtonTooltip',
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

const HoveredTooltip = () => (
  <Tooltip
    content={
      <ContextButtonTooltip
        left={i18next.t('others:Refresh page')}
        right={i18next.t('others:Reload game')}
      />
    }
    position={Position.TOP}
  >
    <Button text="Refresh" />
  </Tooltip>
)

export const ContextButtonTooltipHover = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.hover(canvas.getByRole('button', { name: 'Refresh' }))

    await waitFor(() => {
      expect(within(document.body).getByText(i18next.t('setting:Left click'))).toBeVisible()
    })

    const tooltip = document.body.querySelector('.bp6-tooltip')
    expect(tooltip).toBeInstanceOf(HTMLElement)
    if (!(tooltip instanceof HTMLElement)) return

    const entries = tooltip.querySelectorAll('.info-tooltip-entry')
    expect(entries).toHaveLength(2)
    expect(entries[0].textContent).toContain(i18next.t('setting:Left click'))
    expect(entries[0].textContent).toContain(i18next.t('others:Refresh page'))
    expect(entries[1].textContent).toContain(i18next.t('setting:Right click'))
    expect(entries[1].textContent).toContain(i18next.t('others:Reload game'))
  },
  render: () => <HoveredTooltip />,
} satisfies Story
