/**
 * Shared error formatting for plugin update/install reporting. The Settings
 * Plugins page and the startup auto-update service both report these failures;
 * keeping the formatting in one place prevents the two messages drifting.
 */

const MAX_DISPLAYED_ERROR_LENGTH = 240

export const describeError = (error: unknown): string => {
  const raw = error instanceof Error ? error.message : typeof error === 'string' ? error : ''
  const detail = raw.replace(/\s+/g, ' ').trim()
  return detail.length > MAX_DISPLAYED_ERROR_LENGTH
    ? `${detail.slice(0, MAX_DISPLAYED_ERROR_LENGTH - 3)}...`
    : detail
}

export const summarizeFailures = (failures: Array<{ name: string; error: unknown }>): string =>
  failures
    .map(({ name, error }) => {
      const detail = describeError(error)
      if (!name) return detail
      return detail ? `${name}: ${detail}` : name
    })
    .filter(Boolean)
    .join('; ')
