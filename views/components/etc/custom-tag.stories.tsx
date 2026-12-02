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
    // Standard HTML uses React's className, which renders as the class attribute.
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

export const DashedCustomElementUsesClass = {
  play: async ({ canvasElement }) => {
    const tag = getTag(canvasElement, 'custom-tag-dashed')

    expect(tag.tagName).toBe('POI-INFO')
    expect(tag.textContent).toBe('Dashed custom element content')
    // Dashed custom elements are written with the authored `class` attribute.
    expect(tag.getAttribute('class')).toBe('custom-tag-dashed-class')
    expect(tag.className).toBe('custom-tag-dashed-class')
  },
  render: () => (
    <div data-testid="custom-tag-dashed">
      <CustomTag className="custom-tag-dashed-class" tag="poi-info">
        Dashed custom element content
      </CustomTag>
    </div>
  ),
} satisfies Story
