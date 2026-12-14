import {
  type Asn1Node,
  children,
  content,
  DerError,
  decodeBigInteger,
  decodeBitString,
  decodeBoolean,
  decodeOid,
  decodeSmallInteger,
  decodeString,
  decodeTime,
  encoded,
  expect,
  integerBytes,
  isContext,
  isUniversal,
  readNode,
  Tag,
  TagClass,
  toHex,
} from './der.ts'
import {
  ACCESS_METHODS,
  CERTIFICATE_POLICIES,
  EXT,
  EXTENDED_KEY_USAGES,
  EXTENSION_NAMES,
  HASH_ALGORITHMS,
  KEY_USAGE_BITS,
  NAME_ATTRIBUTES,
  NAMED_CURVES,
  OID_EC,
  OID_QUALIFIER_CPS,
  OID_QUALIFIER_USER_NOTICE,
  OID_RSA,
  OID_RSA_PSS,
  PUBLIC_KEY_ALGORITHMS,
  SIGNATURE_ALGORITHMS,
  TLS_HASH_ALGORITHMS,
  TLS_SIGNATURE_ALGORITHMS,
} from './oids.ts'

export interface NameAttribute {
  oid: string
  /** Key into the localized attribute labels; undefined for unknown OIDs. */
  key?: string
  value: string
}

export interface DistinguishedName {
  attributes: NameAttribute[]
  /** DER encoding as hex, for comparing names byte-for-byte. */
  der: string
}

export interface NamedOid {
  oid: string
  name?: string
}

export type PublicKeyInfo =
  | { type: 'rsa'; algorithm: string; keySize: number; exponent: string; modulus: string }
  | { type: 'ec'; algorithm: string; curve: NamedOid; keySize?: number; publicValue: string }
  | { type: 'other'; algorithm: string; oid: string; keySize?: number; publicValue: string }

export type GeneralNameType = 'dns' | 'email' | 'uri' | 'ip' | 'directory' | 'registeredId' | 'other'

export interface GeneralName {
  type: GeneralNameType
  value: string
}

export interface PolicyInfo extends NamedOid {
  cps: string[]
  notices: string[]
}

export interface SignedCertificateTimestamp {
  version: number
  logId: string
  timestamp: Date
  signatureAlgorithm: string
}

interface ExtensionBase {
  oid: string
  critical: boolean
}

type ExtensionData =
  | { kind: 'subjectAltName'; names: GeneralName[] }
  | { kind: 'issuerAltName'; names: GeneralName[] }
  | { kind: 'keyUsage'; usages: string[] }
  | { kind: 'extKeyUsage'; purposes: NamedOid[] }
  | { kind: 'basicConstraints'; ca: boolean; pathLength?: number }
  | { kind: 'subjectKeyId'; keyId: string }
  | { kind: 'authorityKeyId'; keyId?: string; issuer: GeneralName[]; serialNumber?: string }
  | { kind: 'crlDistributionPoints'; points: GeneralName[] }
  | { kind: 'authorityInfoAccess'; entries: { method: NamedOid; location: GeneralName }[] }
  | { kind: 'certificatePolicies'; policies: PolicyInfo[] }
  | { kind: 'sctList'; scts: SignedCertificateTimestamp[] }
  | { kind: 'nameConstraints'; permitted: GeneralName[]; excluded: GeneralName[] }
  | { kind: 'tlsFeature'; features: string[] }
  | { kind: 'unknown'; name?: string; value: string }

export type CertificateExtension = ExtensionBase & ExtensionData

export type ExtensionKind = CertificateExtension['kind']

export interface Certificate {
  version: number
  serialNumber: string
  signatureAlgorithm: NamedOid
  issuer: DistinguishedName
  subject: DistinguishedName
  notBefore: Date
  notAfter: Date
  publicKey: PublicKeyInfo
  extensions: CertificateExtension[]
  /** Subject and issuer are byte-for-byte identical. */
  selfIssued: boolean
}

// --- Names -----------------------------------------------------------------

function parseName(node: Asn1Node): DistinguishedName {
  expect(node, Tag.Sequence, 'Name')
  const attributes: NameAttribute[] = []
  for (const rdn of children(node)) {
    for (const atv of children(rdn)) {
      const [type, value] = children(atv)
      const oid = decodeOid(expect(type, Tag.Oid, 'attribute type'))
      attributes.push({ oid, key: NAME_ATTRIBUTES[oid], value: value ? decodeString(value) : '' })
    }
  }
  return { attributes, der: toHex(encoded(node), '') }
}

/** The most descriptive single attribute of a name, for use as a title. */
export function displayName(name: DistinguishedName): string {
  for (const key of ['commonName', 'organizationalUnit', 'organization']) {
    const attr = name.attributes.find((a) => a.key === key)
    if (attr?.value) return attr.value
  }
  return name.attributes.at(-1)?.value ?? ''
}

function formatDn(name: DistinguishedName): string {
  const short: Record<string, string> = {
    commonName: 'CN',
    organization: 'O',
    organizationalUnit: 'OU',
    country: 'C',
    state: 'ST',
    locality: 'L',
    domainComponent: 'DC',
  }
  return name.attributes
    .map((a) => `${(a.key && short[a.key]) ?? a.oid}=${a.value}`)
    .reverse()
    .join(', ')
}

function formatIp(bytes: Uint8Array): string {
  const v4 = (b: Uint8Array) => Array.from(b).join('.')
  const v6 = (b: Uint8Array) => {
    const groups: string[] = []
    for (let i = 0; i < 16; i += 2) groups.push(((b[i] << 8) | b[i + 1]).toString(16))
    // Collapse the longest run of zero groups.
    let best = -1
    let bestLen = 0
    for (let i = 0; i < 8; ) {
      if (groups[i] !== '0') {
        i++
        continue
      }
      let j = i
      while (j < 8 && groups[j] === '0') j++
      if (j - i > bestLen) {
        best = i
        bestLen = j - i
      }
      i = j
    }
    if (bestLen < 2) return groups.join(':')
    return `${groups.slice(0, best).join(':')}::${groups.slice(best + bestLen).join(':')}`
  }
  switch (bytes.length) {
    case 4:
      return v4(bytes)
    case 16:
      return v6(bytes)
    // Name constraints carry an address followed by a mask.
    case 8:
      return `${v4(bytes.subarray(0, 4))}/${v4(bytes.subarray(4))}`
    case 32:
      return `${v6(bytes.subarray(0, 16))}/${v6(bytes.subarray(16))}`
    default:
      return toHex(bytes)
  }
}

function parseGeneralName(node: Asn1Node): GeneralName {
  if (node.cls !== TagClass.Context) return { type: 'other', value: toHex(encoded(node)) }
  switch (node.tag) {
    case 1:
      return { type: 'email', value: decodeString(node) }
    case 2:
      return { type: 'dns', value: decodeString(node) }
    case 4:
      return { type: 'directory', value: formatDn(parseName(children(node)[0])) }
    case 6:
      return { type: 'uri', value: decodeString(node) }
    case 7:
      return { type: 'ip', value: formatIp(content(node)) }
    case 8:
      // Implicitly tagged OID: decode the content octets directly.
      return { type: 'registeredId', value: decodeOid(node) }
    default:
      return { type: 'other', value: toHex(content(node)) }
  }
}

const parseGeneralNames = (node: Asn1Node): GeneralName[] => children(node).map(parseGeneralName)

// --- Algorithms and keys ---------------------------------------------------

function parseSignatureAlgorithm(node: Asn1Node): NamedOid {
  const [algorithm, params] = children(node)
  const oid = decodeOid(expect(algorithm, Tag.Oid, 'algorithm'))
  let name = SIGNATURE_ALGORITHMS[oid]
  if (oid === OID_RSA_PSS && isUniversal(params, Tag.Sequence)) {
    // RSASSA-PSS-params ::= SEQUENCE { hashAlgorithm [0] AlgorithmIdentifier DEFAULT sha1, ... }
    const hashParam = children(params).find((p) => isContext(p, 0))
    const hashOid = hashParam ? decodeOid(children(children(hashParam)[0])[0]) : '1.3.14.3.2.26'
    name = `RSASSA-PSS with ${HASH_ALGORITHMS[hashOid] ?? hashOid}`
  }
  return { oid, name }
}

function bitLength(bytes: Uint8Array): number {
  let i = 0
  while (i < bytes.length && bytes[i] === 0) i++
  if (i === bytes.length) return 0
  return (bytes.length - i - 1) * 8 + (32 - Math.clz32(bytes[i]))
}

function parsePublicKey(node: Asn1Node): PublicKeyInfo {
  const [algorithmId, keyNode] = children(node)
  const [algorithmOid, params] = children(algorithmId)
  const oid = decodeOid(expect(algorithmOid, Tag.Oid, 'public key algorithm'))
  const algorithm = PUBLIC_KEY_ALGORITHMS[oid] ?? oid
  const key = decodeBitString(expect(keyNode, Tag.BitString, 'subjectPublicKey')).bytes

  if (oid === OID_RSA || oid === OID_RSA_PSS) {
    const [modulus, exponent] = children(readNode(key))
    const modulusBytes = integerBytes(modulus)
    return {
      type: 'rsa',
      algorithm,
      keySize: bitLength(modulusBytes),
      exponent: decodeBigInteger(exponent).toString(),
      modulus: toHex(modulusBytes),
    }
  }
  if (oid === OID_EC) {
    const curveOid = isUniversal(params, Tag.Oid) ? decodeOid(params) : ''
    const curve = NAMED_CURVES[curveOid]
    return {
      type: 'ec',
      algorithm,
      curve: { oid: curveOid, name: curve?.name },
      keySize: curve?.bits,
      publicValue: toHex(key),
    }
  }
  const fixedSizes: Record<string, number> = {
    '1.3.101.110': 253,
    '1.3.101.111': 448,
    '1.3.101.112': 256,
    '1.3.101.113': 456,
  }
  return { type: 'other', algorithm, oid, keySize: fixedSizes[oid], publicValue: toHex(key) }
}

// --- Extensions ------------------------------------------------------------

function parseKeyUsage(value: Asn1Node): string[] {
  const { bytes } = decodeBitString(expect(value, Tag.BitString, 'KeyUsage'))
  const usages: string[] = []
  KEY_USAGE_BITS.forEach((name, bit) => {
    const byte = bytes[bit >> 3] ?? 0
    if (byte & (0x80 >> (bit & 7))) usages.push(name)
  })
  return usages
}

function parseBasicConstraints(value: Asn1Node): { ca: boolean; pathLength?: number } {
  let ca = false
  let pathLength: number | undefined
  for (const item of children(value)) {
    if (isUniversal(item, Tag.Boolean)) ca = decodeBoolean(item)
    else if (isUniversal(item, Tag.Integer)) pathLength = decodeSmallInteger(item)
  }
  return { ca, pathLength }
}

function parseAuthorityKeyId(value: Asn1Node) {
  let keyId: string | undefined
  let issuer: GeneralName[] = []
  let serialNumber: string | undefined
  for (const item of children(value)) {
    if (isContext(item, 0)) keyId = toHex(content(item))
    else if (isContext(item, 1)) issuer = parseGeneralNames(item)
    else if (isContext(item, 2)) serialNumber = toHex(content(item))
  }
  return { keyId, issuer, serialNumber }
}

function parseCrlDistributionPoints(value: Asn1Node): GeneralName[] {
  const points: GeneralName[] = []
  for (const point of children(value)) {
    // DistributionPoint ::= SEQUENCE { distributionPoint [0] { fullName [0] GeneralNames | ... }, ... }
    const dpName = children(point).find((n) => isContext(n, 0))
    const fullName = dpName && children(dpName).find((n) => isContext(n, 0))
    if (fullName) points.push(...parseGeneralNames(fullName))
  }
  return points
}

function parseAuthorityInfoAccess(value: Asn1Node) {
  return children(value).map((description) => {
    const [method, location] = children(description)
    const oid = decodeOid(method)
    return { method: { oid, name: ACCESS_METHODS[oid] }, location: parseGeneralName(location) }
  })
}

function parseCertificatePolicies(value: Asn1Node): PolicyInfo[] {
  return children(value).map((info) => {
    const [idNode, qualifiers] = children(info)
    const oid = decodeOid(idNode)
    const policy: PolicyInfo = { oid, name: CERTIFICATE_POLICIES[oid], cps: [], notices: [] }
    for (const qualifierInfo of qualifiers ? children(qualifiers) : []) {
      const [qualifierId, qualifier] = children(qualifierInfo)
      const qualifierOid = decodeOid(qualifierId)
      if (qualifierOid === OID_QUALIFIER_CPS) {
        policy.cps.push(decodeString(qualifier))
      } else if (qualifierOid === OID_QUALIFIER_USER_NOTICE) {
        // UserNotice ::= SEQUENCE { noticeRef SEQUENCE OPTIONAL, explicitText DisplayText OPTIONAL }
        const text = children(qualifier).find((n) => !isUniversal(n, Tag.Sequence))
        if (text) policy.notices.push(decodeString(text))
      }
    }
    return policy
  })
}

function parseNameConstraints(value: Asn1Node) {
  // GeneralSubtree ::= SEQUENCE { base GeneralName, minimum [0] DEFAULT 0, maximum [1] OPTIONAL }
  const subtrees = (node: Asn1Node | undefined) =>
    node ? children(node).map((subtree) => parseGeneralName(children(subtree)[0])) : []
  const items = children(value)
  return {
    permitted: subtrees(items.find((n) => isContext(n, 0))),
    excluded: subtrees(items.find((n) => isContext(n, 1))),
  }
}

function parseTlsFeature(value: Asn1Node): string[] {
  const names: Record<number, string> = { 5: 'OCSP Must-Staple (status_request)', 17: 'status_request_v2' }
  return children(value).map((n) => {
    const id = decodeSmallInteger(n)
    return names[id] ?? String(id)
  })
}

/** Parses the TLS-encoded SignedCertificateTimestampList (RFC 6962 3.3). */
function parseSctList(value: Asn1Node): SignedCertificateTimestamp[] {
  const data = content(expect(value, Tag.OctetString, 'SCT list'))
  let p = 0
  const take = (n: number): Uint8Array => {
    if (p + n > data.length) throw new DerError('Truncated SCT list')
    const out = data.subarray(p, p + n)
    p += n
    return out
  }
  const uint = (n: number): number => take(n).reduce((acc, b) => acc * 256 + b, 0)

  const scts: SignedCertificateTimestamp[] = []
  const listEnd = uint(2) + 2
  while (p < listEnd) {
    const sctEnd = uint(2) + p
    const version = uint(1)
    const logId = toHex(take(32))
    const timestamp = new Date(uint(8))
    take(uint(2)) // extensions
    const hash = uint(1)
    const signature = uint(1)
    scts.push({
      version: version + 1,
      logId,
      timestamp,
      signatureAlgorithm: `${TLS_SIGNATURE_ALGORITHMS[signature] ?? signature} with ${TLS_HASH_ALGORITHMS[hash] ?? hash}`,
    })
    p = sctEnd
  }
  return scts
}

function parseExtensionValue(oid: string, octets: Uint8Array): ExtensionData {
  const value = readNode(octets)
  switch (oid) {
    case EXT.subjectAltName:
      return { kind: 'subjectAltName', names: parseGeneralNames(value) }
    case EXT.issuerAltName:
      return { kind: 'issuerAltName', names: parseGeneralNames(value) }
    case EXT.keyUsage:
      return { kind: 'keyUsage', usages: parseKeyUsage(value) }
    case EXT.extKeyUsage:
      return {
        kind: 'extKeyUsage',
        purposes: children(value).map((n) => {
          const purpose = decodeOid(n)
          return { oid: purpose, name: EXTENDED_KEY_USAGES[purpose] }
        }),
      }
    case EXT.basicConstraints:
      return { kind: 'basicConstraints', ...parseBasicConstraints(value) }
    case EXT.subjectKeyId:
      return { kind: 'subjectKeyId', keyId: toHex(content(expect(value, Tag.OctetString, 'key identifier'))) }
    case EXT.authorityKeyId:
      return { kind: 'authorityKeyId', ...parseAuthorityKeyId(value) }
    case EXT.crlDistributionPoints:
      return { kind: 'crlDistributionPoints', points: parseCrlDistributionPoints(value) }
    case EXT.authorityInfoAccess:
      return { kind: 'authorityInfoAccess', entries: parseAuthorityInfoAccess(value) }
    case EXT.certificatePolicies:
      return { kind: 'certificatePolicies', policies: parseCertificatePolicies(value) }
    case EXT.nameConstraints:
      return { kind: 'nameConstraints', ...parseNameConstraints(value) }
    case EXT.tlsFeature:
      return { kind: 'tlsFeature', features: parseTlsFeature(value) }
    case EXT.sctList:
      return { kind: 'sctList', scts: parseSctList(value) }
    default:
      return { kind: 'unknown', name: EXTENSION_NAMES[oid], value: toHex(octets) }
  }
}

function parseExtension(node: Asn1Node): CertificateExtension {
  const parts = children(node)
  const oid = decodeOid(expect(parts[0], Tag.Oid, 'extension id'))
  const critical = isUniversal(parts[1], Tag.Boolean) ? decodeBoolean(parts[1]) : false
  const octets = content(expect(parts.at(-1), Tag.OctetString, 'extension value'))
  try {
    return { oid, critical, ...parseExtensionValue(oid, octets) }
  } catch {
    // A malformed extension should not hide the rest of the certificate.
    return { oid, critical, kind: 'unknown', name: EXTENSION_NAMES[oid], value: toHex(octets) }
  }
}

// --- Certificate -----------------------------------------------------------

export function parseCertificate(der: Uint8Array): Certificate {
  const certificate = expect(readNode(der), Tag.Sequence, 'Certificate')
  const [tbs, outerSignatureAlgorithm] = children(certificate)
  const fields = children(expect(tbs, Tag.Sequence, 'TBSCertificate'))

  let i = 0
  let version = 1
  if (isContext(fields[i], 0)) {
    version = decodeSmallInteger(children(fields[i])[0]) + 1
    i++
  }
  const serial = expect(fields[i++], Tag.Integer, 'serialNumber')
  i++ // signature (repeated in the outer structure)
  const issuer = parseName(fields[i++])
  const [notBefore, notAfter] = children(expect(fields[i++], Tag.Sequence, 'Validity'))
  const subject = parseName(fields[i++])
  const publicKey = parsePublicKey(expect(fields[i++], Tag.Sequence, 'SubjectPublicKeyInfo'))

  let extensions: CertificateExtension[] = []
  for (; i < fields.length; i++) {
    if (isContext(fields[i], 3)) extensions = children(children(fields[i])[0]).map(parseExtension)
  }

  return {
    version,
    serialNumber: toHex(integerBytes(serial)),
    signatureAlgorithm: parseSignatureAlgorithm(expect(outerSignatureAlgorithm, Tag.Sequence, 'signatureAlgorithm')),
    issuer,
    subject,
    notBefore: decodeTime(notBefore),
    notAfter: decodeTime(notAfter),
    publicKey,
    extensions,
    selfIssued: issuer.der === subject.der,
  }
}

export function findExtension<K extends ExtensionKind>(
  certificate: Certificate,
  kind: K,
): Extract<CertificateExtension, { kind: K }> | undefined {
  return certificate.extensions.find((e) => e.kind === kind) as Extract<CertificateExtension, { kind: K }> | undefined
}
