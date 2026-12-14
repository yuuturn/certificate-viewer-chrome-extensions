import { describe, expect, it } from 'vitest'
import ecFixture from '../fixtures/ec-test-cert.json' with { type: 'json' }
import chainFixture from '../fixtures/sample-chain.json' with { type: 'json' }
import { buildChain, validityOf } from './chain.ts'

const DAY = 24 * 60 * 60 * 1000

describe('buildChain', () => {
  it('keeps the leaf-first order and assigns roles', () => {
    const chain = buildChain(chainFixture.certs)
    expect(chain.map((entry) => [entry.id, entry.name, entry.role])).toEqual([
      ['0', 'www.mozilla.org', 'leaf'],
      ['1', 'YR1', 'intermediate'],
      // Cross-signed root: self-named "Root" but issued by another CA.
      ['2', 'Root YR', 'intermediate'],
      ['3', 'ISRG Root X1', 'root'],
    ])
  })

  it('does not call the top certificate a root when the trust anchor is missing', () => {
    const chain = buildChain(chainFixture.certs.slice(0, 2))
    expect(chain.map((entry) => entry.role)).toEqual(['leaf', 'intermediate'])
  })

  it('treats a lone self-signed CA certificate as a root', () => {
    expect(buildChain([ecFixture.cert])[0].role).toBe('root')
  })

  it('throws on a certificate that cannot be parsed', () => {
    expect(() => buildChain(['MAA='])).toThrow()
  })
})

describe('validityOf', () => {
  const [leaf] = buildChain(chainFixture.certs)
  const notBefore = leaf.certificate.notBefore.getTime()
  const notAfter = leaf.certificate.notAfter.getTime()

  it('reports the remaining days while valid', () => {
    expect(validityOf(leaf.certificate, notAfter - 10 * DAY - 1000)).toEqual({ state: 'valid', days: 10 })
    expect(validityOf(leaf.certificate, notBefore)).toMatchObject({ state: 'valid' })
    expect(validityOf(leaf.certificate, notAfter)).toEqual({ state: 'valid', days: 0 })
  })

  it('reports how long ago an expired certificate ended', () => {
    expect(validityOf(leaf.certificate, notAfter + 3 * DAY + 1000)).toEqual({ state: 'expired', days: 3 })
  })

  it('reports when a future certificate starts', () => {
    expect(validityOf(leaf.certificate, notBefore - 2 * DAY)).toEqual({ state: 'notYetValid', days: 2 })
  })
})
