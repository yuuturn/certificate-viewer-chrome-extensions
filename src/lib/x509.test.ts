import { describe, expect, it } from 'vitest'
import ecFixture from '../fixtures/ec-test-cert.json' with { type: 'json' }
import chainFixture from '../fixtures/sample-chain.json' with { type: 'json' }
import { base64ToBytes, decodeOid, readNode } from './der.ts'
import { displayName, findExtension, parseCertificate } from './x509.ts'

const chain = chainFixture.certs.map((c) => parseCertificate(base64ToBytes(c)))
const [leaf, intermediate, crossSigned, root] = chain
const ec = parseCertificate(base64ToBytes(ecFixture.cert))

describe('der', () => {
  it('decodes object identifiers, including large arcs', () => {
    const oid = (hex: string) => decodeOid(readNode(Uint8Array.from(hex.match(/../g) ?? [], (h) => parseInt(h, 16))))
    expect(oid('06092a864886f70d01010b')).toBe('1.2.840.113549.1.1.11')
    expect(oid('0603551d11')).toBe('2.5.29.17')
    // 2.999.3 — the first two arcs share a multi-byte subidentifier
    expect(oid('0603883703')).toBe('2.999.3')
  })
})

describe('parseCertificate: real chain captured from Chrome', () => {
  it('reads the leaf certificate', () => {
    expect(leaf.version).toBe(3)
    expect(leaf.serialNumber).toBe('05:90:F7:78:E5:EF:7C:2D:AE:6A:81:35:BD:C0:4E:F7:7B:4A')
    expect(leaf.signatureAlgorithm.name).toBe('SHA-256 with RSA Encryption')
    expect(displayName(leaf.subject)).toBe('www.mozilla.org')
    expect(leaf.issuer.attributes.map((a) => [a.key, a.value])).toEqual([
      ['country', 'US'],
      ['organization', "Let's Encrypt"],
      ['commonName', 'YR1'],
    ])
    expect(leaf.notBefore.toISOString()).toBe('2026-10-21T01:53:21.000Z')
    expect(leaf.notAfter.toISOString()).toBe('2027-01-19T01:53:20.000Z')
    expect(leaf.selfIssued).toBe(false)
  })

  it('reads the RSA public key', () => {
    expect(leaf.publicKey).toMatchObject({ type: 'rsa', algorithm: 'RSA', keySize: 2048, exponent: '65537' })
    if (leaf.publicKey.type !== 'rsa') throw new Error('unreachable')
    expect(leaf.publicKey.modulus.startsWith('B7:DF:CA:43:53:F8')).toBe(true)
    expect(leaf.publicKey.modulus.split(':')).toHaveLength(256)
    expect(root.publicKey).toMatchObject({ type: 'rsa', keySize: 4096 })
  })

  it('reads the leaf extensions', () => {
    expect(findExtension(leaf, 'keyUsage')).toMatchObject({
      critical: true,
      usages: ['Digital Signature', 'Key Encipherment'],
    })
    expect(findExtension(leaf, 'extKeyUsage')?.purposes).toEqual([
      { oid: '1.3.6.1.5.5.7.3.1', name: 'Server Authentication' },
    ])
    expect(findExtension(leaf, 'basicConstraints')).toMatchObject({ critical: true, ca: false })
    expect(findExtension(leaf, 'subjectKeyId')?.keyId).toBe(
      '4E:E0:50:AC:54:E1:A7:D2:F7:62:91:60:66:F3:F4:A8:D2:08:82:39',
    )
    expect(findExtension(leaf, 'authorityKeyId')?.keyId).toBe(
      '1F:2F:35:BE:46:14:82:CD:40:B1:AE:79:2C:55:78:FA:F7:D4:68:FB',
    )
    expect(findExtension(leaf, 'authorityInfoAccess')?.entries).toEqual([
      {
        method: { oid: '1.3.6.1.5.5.7.48.2', name: 'CA Issuers' },
        location: { type: 'uri', value: 'http://yr1.i.lencr.org/' },
      },
    ])
    expect(findExtension(leaf, 'subjectAltName')?.names).toEqual([{ type: 'dns', value: 'www.mozilla.org' }])
    expect(findExtension(leaf, 'certificatePolicies')?.policies).toEqual([
      { oid: '2.23.140.1.2.1', name: 'Domain Validation', cps: [], notices: [] },
    ])
    expect(findExtension(leaf, 'crlDistributionPoints')?.points).toEqual([
      { type: 'uri', value: 'http://yr1.c.lencr.org/75.crl' },
    ])
  })

  it('reads embedded SCTs', () => {
    const scts = findExtension(leaf, 'sctList')?.scts ?? []
    expect(scts).toHaveLength(2)
    expect(scts[0]).toMatchObject({
      version: 1,
      logId: '00:1A:5D:1A:1C:2D:93:75:B6:48:55:78:F8:2F:71:A1:AE:6E:EF:39:7D:29:7C:8A:E3:15:7B:CA:DE:E1:A0:1E',
      signatureAlgorithm: 'ECDSA with SHA-256',
    })
    expect(scts[0].timestamp.toISOString()).toBe('2026-10-21T02:51:51.641Z')
    // The second SCT carries a non-empty extensions field.
    expect(scts[1].timestamp.toISOString()).toBe('2026-10-21T02:51:52.740Z')
  })

  it('links every certificate to its issuer', () => {
    expect(chain.map((c) => displayName(c.subject))).toEqual(['www.mozilla.org', 'YR1', 'Root YR', 'ISRG Root X1'])
    for (let i = 0; i < chain.length - 1; i++) expect(chain[i].issuer.der).toBe(chain[i + 1].subject.der)
    expect(root.selfIssued).toBe(true)
    expect(crossSigned.selfIssued).toBe(false)
    expect(findExtension(intermediate, 'basicConstraints')).toMatchObject({ ca: true, pathLength: 0 })
    expect(intermediate.serialNumber).toBe('A2:02:53:F1:5F:26:91:C0:5D:C1:CE:13:B9:BC:CA:4E')
  })
})

describe('parseCertificate: generated EC certificate', () => {
  it('reads UTF-8 names', () => {
    expect(ec.subject.attributes.map((a) => [a.key, a.value])).toEqual([
      ['country', 'JP'],
      ['state', '東京都'],
      ['locality', '千代田区'],
      ['organization', 'テスト株式会社'],
      ['organizationalUnit', '開発部'],
      ['commonName', 'Test EC Root'],
    ])
    expect(ec.selfIssued).toBe(true)
    expect(ec.signatureAlgorithm.name).toBe('ECDSA with SHA-256')
  })

  it('reads the EC public key', () => {
    expect(ec.publicKey).toMatchObject({
      type: 'ec',
      algorithm: 'Elliptic Curve',
      curve: { oid: '1.3.132.0.34', name: 'P-384' },
      keySize: 384,
    })
    if (ec.publicKey.type !== 'ec') throw new Error('unreachable')
    // Uncompressed point: 0x04 || X || Y
    expect(ec.publicKey.publicValue.split(':')).toHaveLength(97)
    expect(ec.publicKey.publicValue.startsWith('04:')).toBe(true)
  })

  it('reads every kind of subject alternative name', () => {
    expect(findExtension(ec, 'subjectAltName')?.names).toEqual([
      { type: 'dns', value: 'example.test' },
      { type: 'dns', value: '*.example.test' },
      { type: 'ip', value: '192.0.2.1' },
      { type: 'ip', value: '2001:db8::1' },
      { type: 'email', value: 'admin@example.test' },
      { type: 'uri', value: 'https://example.test/id' },
    ])
  })

  it('reads CA and policy extensions', () => {
    expect(findExtension(ec, 'basicConstraints')).toMatchObject({ critical: true, ca: true, pathLength: 1 })
    expect(findExtension(ec, 'keyUsage')?.usages).toEqual(['Certificate Signing', 'CRL Signing'])
    expect(findExtension(ec, 'extKeyUsage')?.purposes).toEqual([
      { oid: '1.3.6.1.5.5.7.3.1', name: 'Server Authentication' },
      { oid: '1.3.6.1.5.5.7.3.2', name: 'Client Authentication' },
      { oid: '1.2.3.4.5', name: undefined },
    ])
    expect(findExtension(ec, 'certificatePolicies')?.policies).toEqual([
      { oid: '2.23.140.1.2.2', name: 'Organization Validation', cps: [], notices: [] },
      {
        oid: '1.3.6.1.4.1.99999.1',
        name: undefined,
        cps: ['https://example.test/cps'],
        notices: ['利用規約に従います'],
      },
    ])
    expect(findExtension(ec, 'nameConstraints')).toMatchObject({
      critical: true,
      permitted: [{ type: 'dns', value: '.example.test' }],
      excluded: [{ type: 'ip', value: '10.0.0.0/255.0.0.0' }],
    })
    expect(findExtension(ec, 'tlsFeature')?.features).toEqual(['OCSP Must-Staple (status_request)'])
  })

  it('keeps unknown extensions as raw values', () => {
    expect(ec.extensions.find((e) => e.oid === '1.2.3.4.5.6')).toEqual({
      oid: '1.2.3.4.5.6',
      critical: false,
      kind: 'unknown',
      name: undefined,
      value: '0C:06:63:75:73:74:6F:6D',
    })
  })
})

describe('parseCertificate: malformed input', () => {
  it('throws instead of returning partial data', () => {
    expect(() => parseCertificate(new Uint8Array([0x30, 0x03, 0x02, 0x01]))).toThrow()
    expect(() => parseCertificate(base64ToBytes(chainFixture.certs[0]).subarray(0, 200))).toThrow()
  })
})
