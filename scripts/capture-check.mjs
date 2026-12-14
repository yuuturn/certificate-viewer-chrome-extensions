// Manual integration check for src/lib/capture.ts against a real Chrome.
//
//   1. Start a throwaway Chrome:
//        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
//          --headless=new --remote-debugging-port=9347 --user-data-dir="$(mktemp -d)"
//   2. node scripts/capture-check.mjs 9347 https://example.com/ [more urls...]
//
// For each URL it opens a tab, waits for it to load, then runs the same
// capture logic the extension uses and prints the chain it got back.
import { X509Certificate } from 'node:crypto'
import { captureChain, captureChainWithReload } from '../src/lib/capture.ts'

const [port, ...urls] = process.argv.slice(2)
if (!port || urls.length === 0) {
  console.error('usage: node scripts/capture-check.mjs <debugging-port> <url>...')
  process.exit(1)
}
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function openTab(url) {
  const created = await (await fetch(`http://127.0.0.1:${port}/json/new?${url}`, { method: 'PUT' })).json()
  await sleep(5000)
  const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json()
  const target = targets.find((t) => t.id === created.id)
  const ws = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve)
    ws.addEventListener('error', reject)
  })
  let seq = 0
  const pending = new Map()
  ws.addEventListener('message', (event) => {
    const message = JSON.parse(event.data)
    const waiter = pending.get(message.id)
    if (!waiter) return
    pending.delete(message.id)
    if (message.error) waiter.reject(new Error(message.error.message))
    else waiter.resolve(message.result)
  })
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = ++seq
      pending.set(id, { resolve, reject })
      ws.send(JSON.stringify({ id, method, params }))
    })
  const close = async () => {
    ws.close()
    await fetch(`http://127.0.0.1:${port}/json/close/${created.id}`)
  }
  return { url: target.url, send, close }
}

function describe(certs) {
  return certs.map((c) => {
    const x = new X509Certificate(Buffer.from(c, 'base64'))
    const cn = (dn) => dn.split('\n').at(-1)
    return `${cn(x.subject)}  <-  ${cn(x.issuer)}`
  })
}

let failed = false
for (const url of urls) {
  const tab = await openTab(url)
  const origin = new URL(tab.url).origin
  const started = Date.now()
  let certs = await captureChain(tab.send, origin)
  let how = 'in-page request'
  if (certs.length === 0) {
    certs = await captureChainWithReload(tab.send, origin)
    how = 'reload fallback'
  }
  console.log(`\n${tab.url}  (${how}, ${Date.now() - started} ms)`)
  if (certs.length === 0) {
    failed = true
    console.log('  NO CERTIFICATE')
  } else {
    for (const line of describe(certs)) console.log(`  ${line}`)
  }
  await tab.close()
}
process.exit(failed ? 1 : 0)
