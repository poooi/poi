import { X509Certificate } from 'crypto'
import fs from 'fs-extra'

export interface CACertVerifierOptions {
  getCAPath: () => string
  onError: (message: string, error: unknown) => void
}

export interface CACertVerifier {
  verify: (data: string | Buffer) => boolean
}

// Certificate data can be large and repeated handshakes reuse the same peer
// certificate. Keep a small per-verifier LRU so a long-lived process cannot
// grow this cache without bound.
const VERIFICATION_CACHE_LIMIT = 64

/**
 * Build an independent custom-CA verifier. Each caller (main process and game
 * webview renderer) owns its own lazy CA load, failure latch and result cache;
 * nothing is shared across processes or between instances.
 */
export function createCACertVerifier({
  getCAPath,
  onError,
}: CACertVerifierOptions): CACertVerifier {
  let caCert: X509Certificate | undefined
  let caCertLoadFailed = false
  const verificationCache = new Map<string | Buffer, boolean>()

  const ensureCACert = (): void => {
    if (caCertLoadFailed || caCert) {
      return
    }
    const customCertificateAuthority = getCAPath()
    // An empty path means "no custom CA configured". Do not touch the disk,
    // report an error or latch a failure state, so configuring one later works.
    if (!customCertificateAuthority) {
      return
    }
    try {
      const ca = fs.readFileSync(customCertificateAuthority, 'utf8')
      caCert = new X509Certificate(ca)
    } catch (e) {
      onError('CA error', e)
      caCertLoadFailed = true
    }
  }

  const cachedResult = (data: string | Buffer): boolean | undefined => {
    if (!verificationCache.has(data)) {
      return undefined
    }
    const result = verificationCache.get(data)
    // Refresh insertion order for LRU eviction.
    verificationCache.delete(data)
    if (result !== undefined) {
      verificationCache.set(data, result)
    }
    return result
  }

  const cacheResult = (data: string | Buffer, result: boolean): void => {
    if (verificationCache.size >= VERIFICATION_CACHE_LIMIT) {
      const oldest = verificationCache.keys().next().value
      if (oldest !== undefined) {
        verificationCache.delete(oldest)
      }
    }
    verificationCache.set(data, result)
  }

  return {
    verify(data: string | Buffer): boolean {
      ensureCACert()
      if (!caCert) {
        // Unconfigured and failed-CA states return false. Do not cache the
        // unconfigured result: the user may set a CA path without restarting.
        return false
      }

      const cached = cachedResult(data)
      if (cached !== undefined) {
        return cached
      }

      // A malformed peer certificate keeps the caller's original error
      // semantics (it throws), but it must not latch the CA failure state or
      // prevent later peers from being verified.
      const cert = new X509Certificate(data)
      const result = cert.verify(caCert.publicKey)
      cacheResult(data, result)
      return result
    },
  }
}
