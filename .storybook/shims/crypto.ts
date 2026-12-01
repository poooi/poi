/**
 * Small browser replacement for the Node `crypto` surface used by settings.
 * Certificate parsing in the real app uses OpenSSL; stories only need the
 * import to resolve and the validation branch to be reachable.
 */
export class X509Certificate {
  ca = true

  constructor(readonly raw: string) {}
}

export const randomUUID = (): string => globalThis.crypto.randomUUID()

export const webcrypto = globalThis.crypto

export default { randomUUID, webcrypto, X509Certificate }
