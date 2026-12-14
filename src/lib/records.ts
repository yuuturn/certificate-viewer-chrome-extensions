/** Shared between the background service worker and the viewer page. */

export type CaptureError =
  /** The tab is not showing an https:// page. */
  | 'not-https'
  /** Chrome refused to attach the debugger (chrome://, Web Store, another debugger, ...). */
  | 'attach-failed'
  /** Attached fine, but no certificate was recorded for the origin. */
  | 'no-certificate'

export interface CaptureRecord {
  id: string
  /** Tab the chain was read from; used when retrying with a reload. */
  tabId: number
  /** Origin only. The full URL may contain private data, so it is never stored. */
  origin: string
  capturedAt: number
  /** Base64 DER certificates, leaf first, root last. */
  certs: string[]
  error?: CaptureError
  /** Detail from Chrome for `attach-failed`. */
  errorDetail?: string
}

export const RECORD_PREFIX = 'capture:'
export const recordKey = (id: string) => `${RECORD_PREFIX}${id}`

/** Old captures are pruned so session storage does not grow without bound. */
export const MAX_RECORDS = 20

export interface RetryWithReloadMessage {
  type: 'retry-with-reload'
  id: string
}
