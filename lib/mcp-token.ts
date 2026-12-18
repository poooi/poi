import { randomBytes } from 'crypto'

/** A fresh bearer token for poi's MCP server: 32 URL-safe characters. */
export const generateMcpToken = (): string => randomBytes(24).toString('base64url')
