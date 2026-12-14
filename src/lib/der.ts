/**
 * Minimal ASN.1 DER reader. Nodes are views over the original buffer, so no
 * bytes are copied while walking the structure.
 */

export const TagClass = {
  Universal: 0,
  Application: 1,
  Context: 2,
  Private: 3,
} as const

export const Tag = {
  Boolean: 1,
  Integer: 2,
  BitString: 3,
  OctetString: 4,
  Null: 5,
  Oid: 6,
  Utf8String: 12,
  Sequence: 16,
  Set: 17,
  NumericString: 18,
  PrintableString: 19,
  TeletexString: 20,
  Ia5String: 22,
  UtcTime: 23,
  GeneralizedTime: 24,
  VisibleString: 26,
  UniversalString: 28,
  BmpString: 30,
} as const

export interface Asn1Node {
  cls: number
  constructed: boolean
  tag: number
  buf: Uint8Array
  /** Offset of the identifier octet. */
  start: number
  /** Offset of the first content octet. */
  contentStart: number
  /** Offset just past the last content octet. */
  end: number
}

export class DerError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'DerError'
  }
}

export function readNode(buf: Uint8Array, offset = 0, limit = buf.length): Asn1Node {
  let p = offset
  const need = () => {
    if (p >= limit) throw new DerError('Unexpected end of data')
  }
  need()
  const first = buf[p++]
  const cls = first >> 6
  const constructed = (first & 0x20) !== 0
  let tag = first & 0x1f
  if (tag === 0x1f) {
    tag = 0
    let b: number
    do {
      need()
      b = buf[p++]
      tag = tag * 128 + (b & 0x7f)
    } while (b & 0x80)
  }
  need()
  let length = buf[p++]
  if (length & 0x80) {
    const count = length & 0x7f
    if (count === 0) throw new DerError('Indefinite length is not allowed in DER')
    if (count > 4) throw new DerError('Length is too large')
    length = 0
    for (let i = 0; i < count; i++) {
      need()
      length = length * 256 + buf[p++]
    }
  }
  const end = p + length
  if (end > limit) throw new DerError('Value runs past the end of its container')
  return { cls, constructed, tag, buf, start: offset, contentStart: p, end }
}

export function children(node: Asn1Node): Asn1Node[] {
  const out: Asn1Node[] = []
  let p = node.contentStart
  while (p < node.end) {
    const child = readNode(node.buf, p, node.end)
    out.push(child)
    p = child.end
  }
  return out
}

/** Content octets (without identifier and length). */
export const content = (node: Asn1Node): Uint8Array => node.buf.subarray(node.contentStart, node.end)

/** The complete encoding, including identifier and length. */
export const encoded = (node: Asn1Node): Uint8Array => node.buf.subarray(node.start, node.end)

export const isUniversal = (node: Asn1Node | undefined, tag: number): node is Asn1Node =>
  !!node && node.cls === TagClass.Universal && node.tag === tag

export const isContext = (node: Asn1Node | undefined, tag: number): node is Asn1Node =>
  !!node && node.cls === TagClass.Context && node.tag === tag

export function expect(node: Asn1Node | undefined, tag: number, what: string): Asn1Node {
  if (!isUniversal(node, tag)) throw new DerError(`Expected ${what}`)
  return node
}

export function decodeOid(node: Asn1Node): string {
  const bytes = content(node)
  if (bytes.length === 0) throw new DerError('Empty OBJECT IDENTIFIER')
  const arcs: bigint[] = []
  let value = 0n
  for (let i = 0; i < bytes.length; i++) {
    value = (value << 7n) | BigInt(bytes[i] & 0x7f)
    if (bytes[i] & 0x80) continue
    if (arcs.length === 0) {
      // The first subidentifier packs the first two arcs.
      const first = value < 40n ? 0n : value < 80n ? 1n : 2n
      arcs.push(first, value - first * 40n)
    } else {
      arcs.push(value)
    }
    value = 0n
  }
  return arcs.join('.')
}

/** Unsigned magnitude of an INTEGER, with the sign-padding zero removed. */
export function integerBytes(node: Asn1Node): Uint8Array {
  const bytes = content(node)
  return bytes.length > 1 && bytes[0] === 0 ? bytes.subarray(1) : bytes
}

export function decodeSmallInteger(node: Asn1Node): number {
  const bytes = content(node)
  if (bytes.length === 0 || bytes.length > 6) throw new DerError('INTEGER out of range')
  let value = 0
  for (const b of bytes) value = value * 256 + b
  return bytes[0] & 0x80 ? value - 2 ** (8 * bytes.length) : value
}

export function decodeBigInteger(node: Asn1Node): bigint {
  let value = 0n
  for (const b of integerBytes(node)) value = (value << 8n) | BigInt(b)
  return value
}

export function decodeBoolean(node: Asn1Node): boolean {
  return content(node)[0] !== 0
}

export interface BitString {
  unusedBits: number
  bytes: Uint8Array
}

export function decodeBitString(node: Asn1Node): BitString {
  const bytes = content(node)
  if (bytes.length === 0) throw new DerError('Empty BIT STRING')
  return { unusedBits: bytes[0], bytes: bytes.subarray(1) }
}

const latin1 = (bytes: Uint8Array): string => {
  let out = ''
  for (const b of bytes) out += String.fromCharCode(b)
  return out
}

/** Decodes any of the ASN.1 string types to a JS string. */
export function decodeString(node: Asn1Node): string {
  const bytes = content(node)
  if (node.cls !== TagClass.Universal) return latin1(bytes)
  switch (node.tag) {
    case Tag.Utf8String:
      return new TextDecoder('utf-8').decode(bytes)
    case Tag.BmpString:
      return new TextDecoder('utf-16be').decode(bytes)
    case Tag.UniversalString: {
      let out = ''
      for (let i = 0; i + 3 < bytes.length; i += 4) {
        const cp = ((bytes[i] << 24) | (bytes[i + 1] << 16) | (bytes[i + 2] << 8) | bytes[i + 3]) >>> 0
        out += cp <= 0x10ffff ? String.fromCodePoint(cp) : '�'
      }
      return out
    }
    case Tag.NumericString:
    case Tag.PrintableString:
    case Tag.TeletexString:
    case Tag.Ia5String:
    case Tag.VisibleString:
      return latin1(bytes)
    default:
      return toHex(bytes)
  }
}

/** Decodes UTCTime / GeneralizedTime. */
export function decodeTime(node: Asn1Node): Date {
  const text = latin1(content(node))
  let m: RegExpMatchArray | null
  let year: number
  if (isUniversal(node, Tag.UtcTime)) {
    m = text.match(/^(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?Z$/)
    if (!m) throw new DerError(`Invalid UTCTime: ${text}`)
    const yy = Number(m[1])
    year = yy < 50 ? 2000 + yy : 1900 + yy
  } else if (isUniversal(node, Tag.GeneralizedTime)) {
    m = text.match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?(?:\.\d+)?Z$/)
    if (!m) throw new DerError(`Invalid GeneralizedTime: ${text}`)
    year = Number(m[1])
  } else {
    throw new DerError('Expected a time value')
  }
  const date = new Date(0)
  date.setUTCFullYear(year, Number(m[2]) - 1, Number(m[3]))
  date.setUTCHours(Number(m[4]), Number(m[5]), Number(m[6] ?? 0), 0)
  return date
}

/** `AB:CD:EF` style hex, as used by certificate viewers. */
export function toHex(bytes: Uint8Array, separator = ':'): string {
  const parts: string[] = new Array(bytes.length)
  for (let i = 0; i < bytes.length; i++) parts[i] = bytes[i].toString(16).padStart(2, '0').toUpperCase()
  return parts.join(separator)
}

export function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}
