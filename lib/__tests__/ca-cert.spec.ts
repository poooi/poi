import { X509Certificate } from 'crypto'
import fs from 'fs-extra'
import path from 'path'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { createCACertVerifier } from '../ca-cert'

const fixture = (name: string): string =>
  path.join(import.meta.dirname, '__fixtures__', 'ca-cert', name)

const certificateData = (name: string): string => fs.readFileSync(fixture(name), 'utf8')

const ca1Path = fixture('ca1.pem')
const ca2Path = fixture('ca2.pem')
const leaf1 = certificateData('leaf1.pem')
const leaf2 = certificateData('leaf2.pem')

afterEach(() => {
  vi.restoreAllMocks()
})

describe('createCACertVerifier', () => {
  it('accepts a certificate signed by the configured CA', () => {
    const verifier = createCACertVerifier({
      getCAPath: () => ca1Path,
      onError: vi.fn(),
    })

    expect(verifier.verify(leaf1)).toBe(true)
  })

  it('rejects a certificate signed by a different CA', () => {
    const verifier = createCACertVerifier({
      getCAPath: () => ca1Path,
      onError: vi.fn(),
    })

    expect(verifier.verify(leaf2)).toBe(false)
  })

  it('treats an empty path as unconfigured without reporting an error', () => {
    const onError = vi.fn()
    let caPath = ''
    const verifier = createCACertVerifier({
      getCAPath: () => caPath,
      onError,
    })

    expect(verifier.verify(leaf1)).toBe(false)
    expect(onError).not.toHaveBeenCalled()

    // An empty path is not a failure: setting a CA later works without a
    // restart, and the earlier unconfigured result is not cached.
    caPath = ca1Path
    expect(verifier.verify(leaf1)).toBe(true)
    expect(onError).not.toHaveBeenCalled()
  })

  it('latches a configured CA load failure after reporting it once', () => {
    const onError = vi.fn()
    const getCAPath = vi.fn(() => fixture('missing-ca.pem'))
    const readFileSync = vi.spyOn(fs, 'readFileSync')
    const verifier = createCACertVerifier({ getCAPath, onError })

    expect(verifier.verify(leaf1)).toBe(false)
    expect(verifier.verify(leaf2)).toBe(false)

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

    expect(verifier.verify(leaf1)).toBe(false)
    expect(verifier.verify(leaf2)).toBe(false)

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

    expect(verifier1.verify(leaf1)).toBe(true)
    expect(verifier2.verify(leaf1)).toBe(false)
    expect(verifier1.verify(leaf2)).toBe(false)
    expect(verifier2.verify(leaf2)).toBe(true)
  })

  it('caches a repeated certificate verification result', () => {
    const verify = vi.spyOn(X509Certificate.prototype, 'verify')
    const verifier = createCACertVerifier({
      getCAPath: () => ca1Path,
      onError: vi.fn(),
    })

    expect(verifier.verify(leaf1)).toBe(true)
    expect(verifier.verify(leaf1)).toBe(true)
    expect(verify).toHaveBeenCalledTimes(1)
  })

  it('does not let a malformed peer certificate disable the verifier', () => {
    const onError = vi.fn()
    const verifier = createCACertVerifier({
      getCAPath: () => ca1Path,
      onError,
    })

    expect(() => verifier.verify('not a certificate')).toThrow()
    expect(verifier.verify(leaf1)).toBe(true)
    expect(onError).not.toHaveBeenCalled()
  })
})
