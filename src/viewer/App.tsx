import { useEffect, useMemo, useState } from 'react'
import { Button } from 'react-aria-components'
import { formatDateTime, t } from '../i18n.ts'
import { type CaptureRecord, type RetryWithReloadMessage, recordKey } from '../lib/records.ts'
import { CertificateDetails } from './CertificateDetails.tsx'
import { ChainTree } from './ChainTree.tsx'
import { buildChain, type ChainEntry } from './chain.ts'

type LoadState = { status: 'loading' } | { status: 'empty' } | { status: 'loaded'; record: CaptureRecord }

const hasExtensionStorage = typeof chrome !== 'undefined' && !!chrome.storage?.session

/** Outside the extension (vite dev server) there is no capture; show bundled samples instead. */
async function loadDevSample(params: URLSearchParams): Promise<CaptureRecord | undefined> {
  if (!import.meta.env.DEV) return undefined
  const base = { id: 'dev', tabId: -1, origin: 'https://www.mozilla.org', capturedAt: Date.now(), certs: [] }
  const sample = params.get('sample') ?? 'chain'
  switch (sample) {
    case 'chain':
      return { ...base, certs: (await import('../fixtures/sample-chain.json')).default.certs }
    case 'no-root':
      return { ...base, certs: (await import('../fixtures/sample-chain.json')).default.certs.slice(0, 2) }
    case 'ec':
      return {
        ...base,
        origin: 'https://example.test',
        certs: [(await import('../fixtures/ec-test-cert.json')).default.cert],
      }
    case 'not-https':
      return { ...base, origin: 'http://example.test', error: 'not-https' }
    case 'attach-failed':
      return { ...base, origin: '', error: 'attach-failed', errorDetail: 'Cannot access a chrome:// URL' }
    case 'no-certificate':
      return { ...base, error: 'no-certificate' }
    case 'broken':
      return { ...base, certs: ['MAA='] }
    default:
      return undefined
  }
}

function useCaptureRecord(): LoadState {
  const [state, setState] = useState<LoadState>({ status: 'loading' })

  useEffect(() => {
    const params = new URLSearchParams(location.search)
    const id = params.get('id')
    const apply = (record: CaptureRecord | undefined) =>
      setState(record ? { status: 'loaded', record } : { status: 'empty' })

    if (!hasExtensionStorage) {
      void loadDevSample(params).then(apply)
      return
    }
    if (!id) {
      apply(undefined)
      return
    }
    const key = recordKey(id)
    void chrome.storage.session.get(key).then((items) => apply(items[key] as CaptureRecord | undefined))

    // The record is rewritten when a retry finishes.
    const onChanged = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area === 'session' && changes[key]?.newValue) apply(changes[key].newValue as CaptureRecord)
    }
    chrome.storage.onChanged.addListener(onChanged)
    return () => chrome.storage.onChanged.removeListener(onChanged)
  }, [])

  return state
}

function Message({
  title,
  body,
  detail,
  children,
}: {
  title: string
  body?: string
  detail?: string
  children?: React.ReactNode
}) {
  return (
    <div className="mx-auto mt-16 max-w-xl rounded-lg border border-line bg-surface px-8 py-10 text-center">
      <h1 className="text-lg font-semibold">{title}</h1>
      {body && <p className="mt-3 leading-relaxed text-muted">{body}</p>}
      {detail && <p className="mt-3 font-mono text-xs wrap-anywhere text-muted">{detail}</p>}
      {children && <div className="mt-6">{children}</div>}
    </div>
  )
}

function ErrorView({ record }: { record: CaptureRecord }) {
  // The parent remounts this view for every new record, which clears the flag when a retry finishes.
  const [retrying, setRetrying] = useState(false)

  const origin = record.origin || undefined
  switch (record.error) {
    case 'not-https':
      return <Message title={t('notHttpsTitle')} body={t('notHttpsBody')} detail={origin} />
    case 'attach-failed':
      return (
        <Message title={t('attachFailedTitle')} body={t('attachFailedBody')} detail={record.errorDetail ?? origin} />
      )
    default:
      return (
        <Message title={t('noCertificateTitle')} body={t('noCertificateBody')} detail={origin}>
          <Button
            isDisabled={retrying || !hasExtensionStorage}
            onPress={() => {
              setRetrying(true)
              const message: RetryWithReloadMessage = { type: 'retry-with-reload', id: record.id }
              chrome.runtime.sendMessage(message).catch(() => setRetrying(false))
            }}
            className="cursor-pointer rounded-md bg-accent px-4 py-2 font-medium text-surface outline-none data-disabled:cursor-default data-disabled:opacity-60 data-focus-visible:ring-2 data-focus-visible:ring-accent data-focus-visible:ring-offset-2 data-focus-visible:ring-offset-surface data-hovered:opacity-90"
          >
            {retrying ? t('retrying') : t('retryWithReload')}
          </Button>
        </Message>
      )
  }
}

function ChainView({ record, chain }: { record: CaptureRecord; chain: ChainEntry[] }) {
  const [selectedId, setSelectedId] = useState('0')
  const selectedIndex = Math.max(
    0,
    chain.findIndex((entry) => entry.id === selectedId),
  )
  const selected = chain[selectedIndex]
  const issuer = chain[selectedIndex + 1]
  const host = URL.canParse(record.origin) ? new URL(record.origin).host : record.origin

  useEffect(() => {
    document.title = `${chain[0].name} — ${t('appTitle')}`
  }, [chain])

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <header className="mb-6 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h1 className="text-2xl font-semibold">
          {t('appTitle')}
          <span className="ml-3 text-base font-normal text-muted">{host}</span>
        </h1>
        <p className="text-xs text-muted">
          {t('capturedAt')}: {formatDateTime(new Date(record.capturedAt))}
        </p>
      </header>
      <div className="grid items-start gap-6 lg:grid-cols-[19rem_minmax(0,1fr)]">
        <aside className="rounded-lg border border-line bg-surface p-3 lg:sticky lg:top-6">
          <h2 className="px-2 pt-1 pb-2 text-xs font-semibold tracking-wide text-muted">{t('hierarchy')}</h2>
          <ChainTree chain={chain} selectedId={selected.id} onSelect={setSelectedId} />
        </aside>
        <CertificateDetails
          key={selected.id}
          certificate={selected.certificate}
          onSelectIssuer={issuer ? () => setSelectedId(issuer.id) : undefined}
        />
      </div>
    </main>
  )
}

export function App() {
  const state = useCaptureRecord()
  const record = state.status === 'loaded' ? state.record : undefined

  const parsed = useMemo(() => {
    if (!record || record.error || record.certs.length === 0) return undefined
    try {
      return { chain: buildChain(record.certs) }
    } catch (error) {
      return { error: error instanceof Error ? error.message : String(error) }
    }
  }, [record])

  if (state.status === 'loading') return <p className="mt-24 text-center text-muted">{t('loading')}</p>
  if (!record) return <Message title={t('emptyTitle')} body={t('emptyBody')} />
  if (parsed?.chain) return <ChainView key={record.capturedAt} record={record} chain={parsed.chain} />
  if (parsed?.error) return <Message title={t('parseErrorTitle')} detail={parsed.error} />
  return <ErrorView key={record.capturedAt} record={record} />
}
