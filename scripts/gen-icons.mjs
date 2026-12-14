// Renders scripts/icon.svg to the PNG sizes Chrome needs. Requires rsvg-convert
// (macOS: `brew install librsvg`). The generated PNGs are committed, so this
// only has to be run when the icon changes.
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
for (const size of [16, 32, 48, 128]) {
  execFileSync('rsvg-convert', [
    '-w',
    String(size),
    '-h',
    String(size),
    '-o',
    resolve(root, `public/icons/icon-${size}.png`),
    resolve(root, 'scripts/icon.svg'),
  ])
  console.log(`icon-${size}.png`)
}
