# Certificate Viewer for Chrome

[日本語](README-ja.md)

A Chrome extension that displays the current HTTPS page’s TLS certificate chain in a Firefox-style viewer. The chain appears as a tree with the root certificate authority (CA) at the top.

## Install from source

1. With Node.js 24 (see `.nvmrc`), install the dependencies and build the extension:

   ```bash
   npm ci
   npm run build
   ```

2. Open `chrome://extensions`, turn on **Developer mode**, select **Load unpacked**, and choose the `dist/` directory.
3. Visit an HTTPS page and click the extension’s toolbar icon. The certificate viewer opens in a new tab.

Chrome briefly shows a debugging banner because the extension uses `chrome.debugger` to retrieve the chain. The extension detaches the debugger as soon as it finishes.

## How it works

Chrome does not have an extension API equivalent to Firefox’s `webRequest.getSecurityInfo`, so the extension uses the Chrome DevTools Protocol. `Network.getCertificate` can only retrieve certificates for responses recorded after `Network.enable`. The extension therefore:

1. Attaches the debugger to the tab and calls `Network.enable`.
2. Sends one `HEAD` request to the current page’s URL without reloading the page.
3. Retrieves the certificate chain that Chrome validated, in DER format, and detaches the debugger.

The [capture logic](src/lib/capture.ts) retrieves the chain, and the extension’s [X.509 parser](src/lib/x509.ts) processes it locally. Certificate data is not sent to any external service.

## Limitations

- The viewer cannot inspect pages that Chrome does not allow the extension to debug, such as `chrome://` pages or the Chrome Web Store.
- The viewer cannot retrieve certificates from pages blocked by Chrome’s certificate error warning.
- Chrome may omit the trust anchor. If it does, the viewer shows only the issuer name at the top of the tree and marks it as not included in the chain.

## Development

```bash
npm run dev
```

Open `http://localhost:5173/viewer.html` to preview the viewer with sample data. Use `?lang=en` or `?lang=ja` to switch languages, and `?sample=` with one of `ec`, `no-root`, `not-https`, `attach-failed`, `no-certificate`, or `broken` to preview different states.

```bash
npm run check
```

This runs the same checks as CI: lint and formatting (Biome), type checking, tests with coverage (Vitest), and a production build. See the [contributing guide (Japanese)](CONTRIBUTING.md) for branch naming, Conventional Commits, and additional commands.

To verify certificate capture in a running Chrome instance, use [the manual capture check](scripts/capture-check.mjs). Usage instructions are at the top of the script.

## Project structure

| Path                                | Purpose                                                                                          |
| ----------------------------------- | ------------------------------------------------------------------------------------------------ |
| `src/background.ts`                 | Service worker that retrieves certificates and opens the viewer when the toolbar icon is clicked |
| `src/lib/capture.ts`                | Certificate chain retrieval via the Chrome DevTools Protocol                                     |
| `src/lib/der.ts`, `src/lib/x509.ts` | ASN.1 DER and X.509 parsers                                                                      |
| `src/viewer/`                       | Viewer UI built with React, React Aria Components, and Tailwind CSS                              |
| `src/i18n.ts`                       | English and Japanese UI strings                                                                  |
| `public/`                           | Extension manifest, locale files, and icons                                                      |
