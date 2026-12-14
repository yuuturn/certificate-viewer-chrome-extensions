import { base64ToBytes } from '../lib/der.ts'
import { type Certificate, displayName, findExtension, parseCertificate } from '../lib/x509.ts'

export type ChainRole = 'root' | 'intermediate' | 'leaf'

export interface ChainEntry {
  /** Stable key for selection; the position in the chain, leaf = "0". */
  id: string
  certificate: Certificate
  name: string
  role: ChainRole
}

/** Parses a leaf-first list of base64 DER certificates. */
export function buildChain(certs: string[]): ChainEntry[] {
  return certs.map((base64, index) => {
    const certificate = parseCertificate(base64ToBytes(base64))
    const isCa = findExtension(certificate, 'basicConstraints')?.ca ?? false
    const isLast = index === certs.length - 1
    let role: ChainRole = 'intermediate'
    if (isLast && certificate.selfIssued && (isCa || certs.length > 1)) role = 'root'
    else if (index === 0) role = 'leaf'
    return { id: String(index), certificate, name: displayName(certificate.subject), role }
  })
}

export type ValidityState = 'valid' | 'expired' | 'notYetValid'

const DAY = 24 * 60 * 60 * 1000

export function validityOf(certificate: Certificate, now = Date.now()): { state: ValidityState; days: number } {
  if (now < certificate.notBefore.getTime()) {
    return { state: 'notYetValid', days: Math.ceil((certificate.notBefore.getTime() - now) / DAY) }
  }
  if (now > certificate.notAfter.getTime()) {
    return { state: 'expired', days: Math.floor((now - certificate.notAfter.getTime()) / DAY) }
  }
  return { state: 'valid', days: Math.floor((certificate.notAfter.getTime() - now) / DAY) }
}
