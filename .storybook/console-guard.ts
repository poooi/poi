/**
 * Capture console output that a story deliberately provokes.
 *
 * A story supplies a matcher for the diagnostics it expects. Matching calls are
 * collected for an explicit assertion and kept out of the test log; anything
 * else is forwarded to the real console so an unexpected diagnostic is still
 * visible and can fail the story.
 */
export type ConsoleMethod = 'error' | 'warn'

export type ConsoleMatcher = (args: readonly unknown[]) => boolean

export interface ConsoleGuard {
  expected: unknown[][]
  unexpected: unknown[][]
  restore: () => void
}

export const captureExpectedConsole = (
  method: ConsoleMethod,
  isExpected: ConsoleMatcher,
): ConsoleGuard => {
  const original = Reflect.get(console, method) as (...args: unknown[]) => void
  const expected: unknown[][] = []
  const unexpected: unknown[][] = []

  const replacement = (...args: unknown[]) => {
    if (isExpected(args)) {
      expected.push(args)
      return
    }
    unexpected.push(args)
    Reflect.apply(original, console, args)
  }

  Reflect.set(console, method, replacement)

  return {
    expected,
    unexpected,
    restore: () => {
      Reflect.set(console, method, original)
    },
  }
}
