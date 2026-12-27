import { X509Certificate } from 'crypto'
import fs from 'fs-extra'
import path from 'path'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { createCACertVerifier } from '../ca-cert'

const fixture = (name: string): string =>
  path.join(import.meta.dirname, '__fixtures__', 'ca-cert', name)

const certificateData = (name: string): string => fs.readFileSync(fixture(name), 'utf8')

const AUTHORITY_INVALID = 'net::ERR_CERT_AUTHORITY_INVALID'
const LEAF1_URL = 'https://leaf1.example.invalid/'
const LEAF2_URL = 'https://leaf2.example.invalid/'

const ca1Path = fixture('ca1.pem')
const ca2Path = fixture('ca2.pem')
const caExpiredPath = fixture('ca-expired.pem')
const nonCaPath = fixture('non-ca.pem')
const leaf1 = certificateData('leaf1.pem')
const leaf2 = certificateData('leaf2.pem')
const leaf1Ip = certificateData('leaf1-ip.pem')
const leaf1Expired = certificateData('leaf1-expired.pem')
const leaf1Future = certificateData('leaf1-future.pem')
const leafExpiredCa = certificateData('leaf-expired-ca.pem')
const leafNonCa = certificateData('leaf-non-ca.pem')

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('createCACertVerifier', () => {
  it('accepts a certificate signed by the configured CA with matching host', () => {
    const verifier = createCACertVerifier({
      getCAPath: () => ca1Path,
      onError: vi.fn(),
    })

    expect(verifier.verify(leaf1, LEAF1_URL, AUTHORITY_INVALID)).toBe(true)
  })

  it('rejects a certificate signed by a different CA', () => {
    const verifier = createCACertVerifier({
      getCAPath: () => ca1Path,
      onError: vi.fn(),
    })

    expect(verifier.verify(leaf2, LEAF2_URL, AUTHORITY_INVALID)).toBe(false)
  })

  it('rejects a certificate whose SAN does not match the request hostname', () => {
    const verifier = createCACertVerifier({
      getCAPath: () => ca1Path,
      onError: vi.fn(),
    })

    expect(verifier.verify(leaf1, 'https://target.example.invalid/', AUTHORITY_INVALID)).toBe(false)
  })

  it('validates IPv4 and IPv6 literal hostnames against IP SANs', () => {
    const verifier = createCACertVerifier({
      getCAPath: () => ca1Path,
      onError: vi.fn(),
    })

    expect(verifier.verify(leaf1Ip, 'https://127.0.0.1:8443/path', AUTHORITY_INVALID)).toBe(true)
    expect(verifier.verify(leaf1Ip, 'https://[::1]:8443/path', AUTHORITY_INVALID)).toBe(true)
    expect(verifier.verify(leaf1Ip, 'https://127.0.0.2/', AUTHORITY_INVALID)).toBe(false)
    expect(verifier.verify(leaf1Ip, 'https://[::2]/', AUTHORITY_INVALID)).toBe(false)
  })

  it('rejects malformed URLs and URLs without a hostname without throwing', () => {
    const verifier = createCACertVerifier({
      getCAPath: () => ca1Path,
      onError: vi.fn(),
    })

    expect(verifier.verify(leaf1, 'not a valid url', AUTHORITY_INVALID)).toBe(false)
    expect(verifier.verify(leaf1, '', AUTHORITY_INVALID)).toBe(false)
    expect(verifier.verify(leaf1, 'file:///etc/hosts', AUTHORITY_INVALID)).toBe(false)
  })

  it('rejects expired and not-yet-valid leaf certificates', () => {
    const verifier = createCACertVerifier({
      getCAPath: () => ca1Path,
      onError: vi.fn(),
    })

    expect(verifier.verify(leaf1Expired, LEAF1_URL, AUTHORITY_INVALID)).toBe(false)
    expect(verifier.verify(leaf1Future, LEAF1_URL, AUTHORITY_INVALID)).toBe(false)
  })

  it('rejects certificates signed by an expired CA', () => {
    const verifier = createCACertVerifier({
      getCAPath: () => caExpiredPath,
      onError: vi.fn(),
    })

    expect(verifier.verify(leafExpiredCa, LEAF1_URL, AUTHORITY_INVALID)).toBe(false)
  })

  it('rejects certificates signed by a non-CA certificate (CA:FALSE)', () => {
    const verifier = createCACertVerifier({
      getCAPath: () => nonCaPath,
      onError: vi.fn(),
    })

    expect(verifier.verify(leafNonCa, LEAF1_URL, AUTHORITY_INVALID)).toBe(false)
  })

  it('rejects error codes other than net::ERR_CERT_AUTHORITY_INVALID', () => {
    const verifier = createCACertVerifier({
      getCAPath: () => ca1Path,
      onError: vi.fn(),
    })

    expect(verifier.verify(leaf1, LEAF1_URL, 'net::ERR_CERT_COMMON_NAME_INVALID')).toBe(false)
    expect(verifier.verify(leaf1, LEAF1_URL, 'net::ERR_CERT_DATE_INVALID')).toBe(false)
    expect(verifier.verify(leaf1, LEAF1_URL, 'net::ERR_CERT_REVOKED')).toBe(false)
    expect(verifier.verify(leaf1, LEAF1_URL, '')).toBe(false)
  })

  it('treats an empty path as unconfigured without reporting an error', () => {
    const onError = vi.fn()
    let caPath = ''
    const verifier = createCACertVerifier({
      getCAPath: () => caPath,
      onError,
    })

    expect(verifier.verify(leaf1, LEAF1_URL, AUTHORITY_INVALID)).toBe(false)
    expect(onError).not.toHaveBeenCalled()

    // An empty path is not a failure: setting a CA later works without a
    // restart, and the earlier unconfigured result is not cached.
    caPath = ca1Path
    expect(verifier.verify(leaf1, LEAF1_URL, AUTHORITY_INVALID)).toBe(true)
    expect(onError).not.toHaveBeenCalled()
  })

  it('latches a configured CA load failure after reporting it once', () => {
    const onError = vi.fn()
    const getCAPath = vi.fn(() => fixture('missing-ca.pem'))
    const readFileSync = vi.spyOn(fs, 'readFileSync')
    const verifier = createCACertVerifier({ getCAPath, onError })

    expect(verifier.verify(leaf1, LEAF1_URL, AUTHORITY_INVALID)).toBe(false)
    expect(verifier.verify(leaf2, LEAF2_URL, AUTHORITY_INVALID)).toBe(false)

    expect(onError).toHaveBeenCalledTimes(1)
    expect(onError).toHaveBeenCalledWith('CA error', expect.any(Error))
    expect(getCAPath).toHaveBeenCalledTimes(1)
    expect(readFileSync).toHaveBeenCalledTimes(1)
  })

  it('latches a configured CA parse failure after reporting it once', () => {
    const onError = vi.fn()
    const verifier = createCACertVerifier({
      getCAPath: () => fixture('malformed.pem'),
      onError,
    })

    expect(verifier.verify(leaf1, LEAF1_URL, AUTHORITY_INVALID)).toBe(false)
    expect(verifier.verify(leaf2, LEAF2_URL, AUTHORITY_INVALID)).toBe(false)

    expect(onError).toHaveBeenCalledTimes(1)
    expect(onError).toHaveBeenCalledWith('CA error', expect.any(Error))
  })

  it('keeps the CA state and result cache independent per verifier', () => {
    const verifier1 = createCACertVerifier({
      getCAPath: () => ca1Path,
      onError: vi.fn(),
    })
    const verifier2 = createCACertVerifier({
      getCAPath: () => ca2Path,
      onError: vi.fn(),
    })

    expect(verifier1.verify(leaf1, LEAF1_URL, AUTHORITY_INVALID)).toBe(true)
    expect(verifier2.verify(leaf1, LEAF1_URL, AUTHORITY_INVALID)).toBe(false)
    expect(verifier1.verify(leaf2, LEAF2_URL, AUTHORITY_INVALID)).toBe(false)
    expect(verifier2.verify(leaf2, LEAF2_URL, AUTHORITY_INVALID)).toBe(true)
  })

  it('caches a repeated certificate verification result for the same host', () => {
    const verify = vi.spyOn(X509Certificate.prototype, 'verify')
    const verifier = createCACertVerifier({
      getCAPath: () => ca1Path,
      onError: vi.fn(),
    })

    expect(verifier.verify(leaf1, LEAF1_URL, AUTHORITY_INVALID)).toBe(true)
    expect(
      verifier.verify(leaf1, 'https://LEAF1.example.invalid:8443/other', AUTHORITY_INVALID),
    ).toBe(true)
    expect(verify).toHaveBeenCalledTimes(1)
  })

  it('isolates cached verification results across distinct hostnames', () => {
    const verifier = createCACertVerifier({
      getCAPath: () => ca1Path,
      onError: vi.fn(),
    })

    expect(verifier.verify(leaf1, LEAF1_URL, AUTHORITY_INVALID)).toBe(true)
    expect(verifier.verify(leaf1, 'https://other.example.invalid/', AUTHORITY_INVALID)).toBe(false)
    expect(verifier.verify(leaf1, LEAF1_URL, AUTHORITY_INVALID)).toBe(true)
  })

  it('expires cached positive results once the certificate passes validToDate', () => {
    vi.useFakeTimers()
    // leaf1Expired is valid from 2019-01-01 to 2020-01-02; ca1 is valid from 2020-01-01.
    // Set time inside both validity windows (2020-01-01T12:00:00Z).
    vi.setSystemTime(new Date('2020-01-01T12:00:00Z'))

    const verifier = createCACertVerifier({
      getCAPath: () => ca1Path,
      onError: vi.fn(),
    })

    expect(verifier.verify(leaf1Expired, LEAF1_URL, AUTHORITY_INVALID)).toBe(true)

    // Advance past leaf1Expired.validToDate (2020-01-02T00:00:00Z).
    vi.setSystemTime(new Date('2020-01-02T00:00:01Z'))
    expect(verifier.verify(leaf1Expired, LEAF1_URL, AUTHORITY_INVALID)).toBe(false)
  })

  it('does not let a malformed peer certificate disable the verifier', () => {
    const onError = vi.fn()
    const verifier = createCACertVerifier({
      getCAPath: () => ca1Path,
      onError,
    })

    expect(() => verifier.verify('not a certificate', LEAF1_URL, AUTHORITY_INVALID)).toThrow()
    expect(verifier.verify(leaf1, LEAF1_URL, AUTHORITY_INVALID)).toBe(true)
    expect(onError).not.toHaveBeenCalled()
  })
})
