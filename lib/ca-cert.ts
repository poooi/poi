import { X509Certificate } from 'crypto'
import fs from 'fs-extra'
import { isIP } from 'net'

export interface CACertVerifierOptions {
  getCAPath: () => string
  onError: (message: string, error: unknown) => void
}

export interface CACertVerifier {
  verify: (data: string | Buffer, url: string, error: string) => boolean
}

interface VerificationCacheEntry {
  result: boolean
  expiresAt?: number
}

// Only override Chromium's trust decision when the sole failure is an untrusted
// certificate authority (e.g. a user-configured custom CA). Other errors such
// as ERR_CERT_COMMON_NAME_INVALID or ERR_CERT_DATE_INVALID must stay rejected.
const CERT_AUTHORITY_INVALID_ERROR = 'net::ERR_CERT_AUTHORITY_INVALID'

// Certificate data can be large and repeated handshakes reuse the same peer
// certificate. Keep a small per-verifier LRU so a long-lived process cannot
// grow this cache without bound.
const VERIFICATION_CACHE_LIMIT = 64

const parseHostname = (url: string): string | undefined => {
  try {
    const { hostname } = new URL(url)
    if (!hostname) {
      return undefined
    }
    return hostname.startsWith('[') && hostname.endsWith(']') ? hostname.slice(1, -1) : hostname
  } catch {
    return undefined
  }
}

const isWithinValidity = (certificate: X509Certificate, now: number): boolean => {
  const validFrom = certificate.validFromDate.getTime()
  const validTo = certificate.validToDate.getTime()
  return !Number.isNaN(validFrom) && !Number.isNaN(validTo) && now >= validFrom && now <= validTo
}

const matchesHost = (certificate: X509Certificate, hostname: string): boolean =>
  isIP(hostname) ? Boolean(certificate.checkIP(hostname)) : Boolean(certificate.checkHost(hostname))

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
  const verificationCache = new Map<string, VerificationCacheEntry>()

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

  const cachedResult = (cacheKey: string, now: number): boolean | undefined => {
    const entry = verificationCache.get(cacheKey)
    if (entry === undefined) {
      return undefined
    }
    if (entry.expiresAt !== undefined && now > entry.expiresAt) {
      verificationCache.delete(cacheKey)
      return undefined
    }
    // Refresh insertion order for LRU eviction.
    verificationCache.delete(cacheKey)
    verificationCache.set(cacheKey, entry)
    return entry.result
  }

  const cacheResult = (cacheKey: string, entry: VerificationCacheEntry): void => {
    if (verificationCache.size >= VERIFICATION_CACHE_LIMIT) {
      const oldest = verificationCache.keys().next().value
      if (oldest !== undefined) {
        verificationCache.delete(oldest)
      }
    }
    verificationCache.set(cacheKey, entry)
  }

  return {
    verify(data: string | Buffer, url: string, error: string): boolean {
      if (error !== CERT_AUTHORITY_INVALID_ERROR) {
        return false
      }

      const hostname = parseHostname(url)
      if (!hostname) {
        return false
      }

      ensureCACert()
      if (!caCert) {
        // Unconfigured and failed-CA states return false. Do not cache the
        // unconfigured result: the user may set a CA path without restarting.
        return false
      }

      const now = Date.now()
      if (!caCert.ca || !isWithinValidity(caCert, now)) {
        return false
      }

      // A malformed peer certificate keeps the caller's original error
      // semantics (it throws), but it must not latch the CA failure state or
      // prevent later peers from being verified.
      const cert = new X509Certificate(data)
      const cacheKey = `${cert.fingerprint256}\0${hostname}`

      const cached = cachedResult(cacheKey, now)
      if (cached !== undefined) {
        return cached
      }

      const result =
        isWithinValidity(cert, now) &&
        cert.checkIssued(caCert) &&
        cert.verify(caCert.publicKey) &&
        matchesHost(cert, hostname)

      if (result) {
        const expiresAt = Math.min(caCert.validToDate.getTime(), cert.validToDate.getTime())
        cacheResult(cacheKey, { result: true, expiresAt })
      } else if (now >= cert.validFromDate.getTime()) {
        // Do not cache failures for not-yet-valid certificates so they can
        // succeed once their validity window starts.
        cacheResult(cacheKey, { result: false })
      }

      return result
    },
  }
}
