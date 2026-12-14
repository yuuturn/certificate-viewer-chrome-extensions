/**
 * Reads the certificate chain of a page through the Chrome DevTools Protocol.
 *
 * `Network.getCertificate` does not look at the tab's current connection: it
 * answers from the responses the inspector recorded *after* `Network.enable`.
 * So right after attaching it returns nothing. We make the page issue one
 * small same-origin request, which gets recorded together with the verified
 * chain (leaf first, root last), and read it back.
 *
 * This module only depends on a `send` function so it can be driven by
 * `chrome.debugger` in the extension and by a raw CDP socket in tests.
 */

export type CdpSend = (method: string, params?: Record<string, unknown>) => Promise<unknown>

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

async function getCertificate(send: CdpSend, origin: string): Promise<string[]> {
  const result = (await send('Network.getCertificate', { origin })) as { tableNames?: string[] }
  return result.tableNames ?? []
}

/**
 * Issues a request for the page's own URL from an isolated world, so that a
 * page which has replaced `window.fetch` cannot interfere. Redirect responses
 * carry no certificate, hence the document URL rather than the origin root.
 */
async function requestOwnUrl(send: CdpSend, method: 'HEAD' | 'GET'): Promise<void> {
  const { frameTree } = (await send('Page.getFrameTree')) as { frameTree: { frame: { id: string } } }
  const { executionContextId } = (await send('Page.createIsolatedWorld', {
    frameId: frameTree.frame.id,
    worldName: 'certificate-viewer',
  })) as { executionContextId: number }
  await send('Runtime.evaluate', {
    contextId: executionContextId,
    awaitPromise: true,
    returnByValue: true,
    expression: `fetch(location.href, { method: '${method}', cache: 'no-store', signal: AbortSignal.timeout(8000) })
      .then((r) => r.status, () => 0)`,
  })
}

/** Returns the base64 DER chain for `origin`, or an empty array if Chrome recorded none. */
export async function captureChain(send: CdpSend, origin: string): Promise<string[]> {
  await send('Network.enable')
  // A service worker may answer from its cache, which has no TLS details.
  await send('Network.setBypassServiceWorker', { bypass: true })
  for (const method of ['HEAD', 'GET'] as const) {
    try {
      await requestOwnUrl(send, method)
    } catch {
      // e.g. the frame navigated away mid-request; the next attempt may still work.
    }
    const certs = await getCertificate(send, origin)
    if (certs.length > 0) return certs
  }
  return []
}

/**
 * Fallback for pages where the in-page request yields nothing (for example a
 * URL that now redirects): reload the tab while the Network domain is enabled
 * and wait for the document response to be recorded.
 */
export async function captureChainWithReload(send: CdpSend, origin: string, timeoutMs = 15000): Promise<string[]> {
  // The tab may have moved on since the first attempt; never reload an unrelated page.
  const { frameTree } = (await send('Page.getFrameTree')) as { frameTree: { frame: { url: string } } }
  if (!URL.canParse(frameTree.frame.url) || new URL(frameTree.frame.url).origin !== origin) return []
  await send('Network.enable')
  await send('Network.setBypassServiceWorker', { bypass: true })
  await send('Page.reload')
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    await sleep(250)
    const certs = await getCertificate(send, origin)
    if (certs.length > 0) return certs
  }
  return []
}
