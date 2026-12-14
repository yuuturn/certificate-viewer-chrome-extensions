import { afterEach, describe, expect, it, vi } from 'vitest'
import { type CdpSend, captureChain, captureChainWithReload } from './capture.ts'

const ORIGIN = 'https://example.test'

interface FakeOptions {
  /** Chain returned by Network.getCertificate once enough requests were recorded. */
  certs?: string[]
  /** Number of in-page requests (or reloads) needed before the chain is available. */
  availableAfter?: number
  frameUrl?: string
  failEvaluate?: boolean
}

/** A scripted DevTools session that records every command it receives. */
function fakeSession({
  certs = ['LEAF', 'ROOT'],
  availableAfter = 1,
  frameUrl = `${ORIGIN}/page`,
  failEvaluate,
}: FakeOptions = {}) {
  const calls: { method: string; params?: Record<string, unknown> }[] = []
  let recorded = 0
  const send: CdpSend = async (method, params) => {
    calls.push({ method, params })
    switch (method) {
      case 'Page.getFrameTree':
        return { frameTree: { frame: { id: 'frame-1', url: frameUrl } } }
      case 'Page.createIsolatedWorld':
        return { executionContextId: 7 }
      case 'Runtime.evaluate':
        if (failEvaluate) throw new Error('Cannot find context with specified id')
        recorded++
        return { result: { value: 200 } }
      case 'Page.reload':
        recorded++
        return {}
      case 'Network.getCertificate':
        return { tableNames: recorded >= availableAfter ? certs : [] }
      default:
        return {}
    }
  }
  const methods = () => calls.map((call) => call.method)
  const expressions = () =>
    calls.filter((call) => call.method === 'Runtime.evaluate').map((call) => String(call.params?.expression))
  return { send, calls, methods, expressions }
}

afterEach(() => {
  vi.useRealTimers()
})

describe('captureChain', () => {
  it('enables the Network domain before asking the page for a request', async () => {
    const session = fakeSession()
    await expect(captureChain(session.send, ORIGIN)).resolves.toEqual(['LEAF', 'ROOT'])
    expect(session.methods()).toEqual([
      'Network.enable',
      'Network.setBypassServiceWorker',
      'Page.getFrameTree',
      'Page.createIsolatedWorld',
      'Runtime.evaluate',
      'Network.getCertificate',
    ])
    expect(session.calls.at(-1)?.params).toEqual({ origin: ORIGIN })
  })

  it('runs the request in an isolated world of the main frame', async () => {
    const session = fakeSession()
    await captureChain(session.send, ORIGIN)
    const world = session.calls.find((call) => call.method === 'Page.createIsolatedWorld')
    const evaluate = session.calls.find((call) => call.method === 'Runtime.evaluate')
    expect(world?.params).toMatchObject({ frameId: 'frame-1' })
    expect(evaluate?.params).toMatchObject({ contextId: 7, awaitPromise: true })
    expect(session.expressions()[0]).toContain("method: 'HEAD'")
  })

  it('falls back to GET when HEAD records no certificate', async () => {
    const session = fakeSession({ availableAfter: 2 })
    await expect(captureChain(session.send, ORIGIN)).resolves.toEqual(['LEAF', 'ROOT'])
    expect(session.expressions().map((e) => e.match(/method: '(\w+)'/)?.[1])).toEqual(['HEAD', 'GET'])
  })

  it('returns an empty chain when nothing was recorded', async () => {
    const session = fakeSession({ availableAfter: Number.POSITIVE_INFINITY })
    await expect(captureChain(session.send, ORIGIN)).resolves.toEqual([])
    expect(session.methods().filter((m) => m === 'Network.getCertificate')).toHaveLength(2)
  })

  it('still reads the certificate when the in-page request throws', async () => {
    const session = fakeSession({ failEvaluate: true, availableAfter: 0 })
    await expect(captureChain(session.send, ORIGIN)).resolves.toEqual(['LEAF', 'ROOT'])
  })
})

describe('captureChainWithReload', () => {
  it('reloads the tab and polls until the document response is recorded', async () => {
    vi.useFakeTimers()
    const session = fakeSession()
    const result = captureChainWithReload(session.send, ORIGIN)
    await vi.advanceTimersByTimeAsync(300)
    await expect(result).resolves.toEqual(['LEAF', 'ROOT'])
    expect(session.methods()).toEqual([
      'Page.getFrameTree',
      'Network.enable',
      'Network.setBypassServiceWorker',
      'Page.reload',
      'Network.getCertificate',
    ])
  })

  it('does not reload a tab that has navigated to another origin', async () => {
    const session = fakeSession({ frameUrl: 'https://elsewhere.test/' })
    await expect(captureChainWithReload(session.send, ORIGIN)).resolves.toEqual([])
    expect(session.methods()).toEqual(['Page.getFrameTree'])
  })

  it('does not reload an error page', async () => {
    const session = fakeSession({ frameUrl: 'chrome-error://chromewebdata/' })
    await expect(captureChainWithReload(session.send, ORIGIN)).resolves.toEqual([])
    expect(session.methods()).not.toContain('Page.reload')
  })

  it('gives up after the timeout', async () => {
    vi.useFakeTimers()
    const session = fakeSession({ availableAfter: Number.POSITIVE_INFINITY })
    const result = captureChainWithReload(session.send, ORIGIN, 1000)
    await vi.advanceTimersByTimeAsync(1500)
    await expect(result).resolves.toEqual([])
    expect(session.methods().filter((m) => m === 'Page.reload')).toHaveLength(1)
  })
})
