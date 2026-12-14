import { type CdpSend, captureChain, captureChainWithReload } from './lib/capture.ts'
import {
  type CaptureRecord,
  MAX_RECORDS,
  RECORD_PREFIX,
  type RetryWithReloadMessage,
  recordKey,
} from './lib/records.ts'

const PROTOCOL_VERSION = '1.3'

/** Attaches the debugger to a tab for the duration of `task`, then always detaches. */
async function withDebugger<T>(tabId: number, task: (send: CdpSend) => Promise<T>): Promise<T> {
  const target: chrome.debugger.Debuggee = { tabId }
  await chrome.debugger.attach(target, PROTOCOL_VERSION)
  try {
    return await task((method, params) => chrome.debugger.sendCommand(target, method, params))
  } finally {
    await chrome.debugger.detach(target).catch(() => {})
  }
}

async function capture(
  tabId: number,
  origin: string,
  strategy: typeof captureChain,
): Promise<Pick<CaptureRecord, 'certs' | 'error' | 'errorDetail'>> {
  try {
    const certs = await withDebugger(tabId, (send) => strategy(send, origin))
    return certs.length > 0 ? { certs } : { certs: [], error: 'no-certificate' }
  } catch (error) {
    return { certs: [], error: 'attach-failed', errorDetail: error instanceof Error ? error.message : String(error) }
  }
}

async function saveRecord(record: CaptureRecord): Promise<void> {
  await chrome.storage.session.set({ [recordKey(record.id)]: record })
  const all = await chrome.storage.session.get(null)
  const stale = Object.entries(all)
    .filter(([key]) => key.startsWith(RECORD_PREFIX))
    .map(([key, value]) => ({ key, capturedAt: (value as CaptureRecord).capturedAt }))
    .sort((a, b) => b.capturedAt - a.capturedAt)
    .slice(MAX_RECORDS)
    .map((entry) => entry.key)
  if (stale.length > 0) await chrome.storage.session.remove(stale)
}

chrome.action.onClicked.addListener(async (tab) => {
  if (tab.id === undefined) return
  const viewerUrl = chrome.runtime.getURL('viewer.html')
  if (tab.url?.startsWith(viewerUrl)) return

  let origin = ''
  let isHttps = false
  try {
    const url = new URL(tab.url ?? '')
    origin = url.origin
    isHttps = url.protocol === 'https:'
  } catch {
    // No URL available (e.g. a page the extension may not see).
  }

  const record: CaptureRecord = {
    id: crypto.randomUUID(),
    tabId: tab.id,
    origin,
    capturedAt: Date.now(),
    certs: [],
    ...(isHttps ? await capture(tab.id, origin, captureChain) : { error: 'not-https' as const }),
  }
  await saveRecord(record)
  await chrome.tabs.create({
    url: `${viewerUrl}?id=${record.id}`,
    index: tab.index + 1,
    openerTabId: tab.id,
  })
})

chrome.runtime.onMessage.addListener((message: RetryWithReloadMessage, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id || message?.type !== 'retry-with-reload') return
  void (async () => {
    const key = recordKey(message.id)
    const record = (await chrome.storage.session.get(key))[key] as CaptureRecord | undefined
    if (!record) return sendResponse(false)
    const result = await capture(record.tabId, record.origin, captureChainWithReload)
    await saveRecord({ ...record, error: undefined, errorDetail: undefined, ...result, capturedAt: Date.now() })
    sendResponse(true)
  })()
  return true // keep the message channel open for the async response
})
