import type { Meta, StoryObj } from '@storybook/react-vite'

import React from 'react'
import { expect, within } from 'storybook/test'

import { CustomTag } from './custom-tag'

const getTag = (canvasElement: HTMLElement, testId: string): HTMLElement => {
  const host = within(canvasElement).getByTestId(testId)
  const tag = host.firstElementChild
  expect(tag).toBeInstanceOf(HTMLElement)
  if (!(tag instanceof HTMLElement)) throw new Error(`custom tag ${testId} not rendered`)
  return tag
}

const meta = {
  component: CustomTag,
  parameters: {
    layout: 'centered',
  },
  title: 'Foundation/CustomTag',
} satisfies Meta<typeof CustomTag>

export default meta

type Story = StoryObj<typeof meta>

export const DefaultDiv = {
  play: async ({ canvasElement }) => {
    const tag = getTag(canvasElement, 'custom-tag-default')

    expect(tag.tagName).toBe('DIV')
    expect(tag.textContent).toBe('Default div content')
    expect(tag.getAttribute('class')).toBeNull()
  },
  render: () => (
    <div data-testid="custom-tag-default">
      <CustomTag>Default div content</CustomTag>
    </div>
  ),
} satisfies Story

export const CustomElementWithClass = {
  play: async ({ canvasElement }) => {
    const tag = getTag(canvasElement, 'custom-tag-classed')

    expect(tag.tagName).toBe('SECTION')
    expect(tag.textContent).toBe('Classed section content')
    // CustomTag deliberately writes the DOM `class` attribute instead of
    // React's `className` prop so custom elements receive it as authored.
    expect(tag.getAttribute('class')).toBe('custom-tag-class')
    expect(tag.className).toBe('custom-tag-class')
    expect(tag.hasAttribute('classname')).toBe(false)
  },
  render: () => (
    <div data-testid="custom-tag-classed">
      <CustomTag className="custom-tag-class" tag="section">
        Classed section content
      </CustomTag>
    </div>
  ),
} satisfies Story
