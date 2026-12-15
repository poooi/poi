import { expect, waitFor } from 'storybook/test'

/**
 * Every fleet deck's stat bar is held to the tallest one's height (FleetStatHeightScope), so the
 * ship list starts at the same spot on every fleet tab however each bar wraps.
 * Resolves to each bar's own content height, in fleet order.
 */
export const expectStatBarsAligned = async (canvasElement: HTMLElement, fleetCount = 4) => {
  const measure = () =>
    Array.from({ length: fleetCount }, (_, index) => {
      const deck = canvasElement.querySelectorAll('.ship-deck')[index]
      const stat = deck?.querySelector('.fleet-stat')
      if (!stat?.firstElementChild) throw new Error(`fleet stat ${index} was not rendered`)
      return {
        bar: stat.getBoundingClientRect().height,
        content: stat.firstElementChild.getBoundingClientRect().height,
      }
    })
  await waitFor(() => {
    const heights = measure()
    const tallest = Math.max(...heights.map(({ content }) => content))
    expect(tallest).toBeGreaterThan(0)
    for (const { bar } of heights) expect(bar).toBeCloseTo(tallest, 1)
  })
  return measure().map(({ content }) => content)
}
