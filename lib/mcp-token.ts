/**
 * A fresh bearer token for poi's MCP server: 32 URL-safe characters (24 random bytes).
 *
 * Uses Web Crypto rather than Node's `crypto`, so the same helper runs in the main process,
 * the settings page and the Storybook browser build.
 */
export const generateMcpToken = (): string => {
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(24))
  const binary = Array.from(bytes, (byte) => String.fromCharCode(byte)).join('')
  // 24 bytes encode to 32 base64 characters with no padding.
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_')
}
