import { resolve } from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

const root = import.meta.dirname

// The extension has two entry points: the viewer page (React) and the
// background service worker. manifest.json, _locales and icons live in
// public/ and are copied to dist/ as-is, so dist/ can be loaded directly
// from chrome://extensions.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    target: 'chrome123',
    rolldownOptions: {
      input: {
        viewer: resolve(root, 'viewer.html'),
        background: resolve(root, 'src/background.ts'),
      },
      output: {
        entryFileNames: (chunk) => (chunk.name === 'background' ? 'background.js' : 'assets/[name]-[hash].js'),
      },
    },
  },
  test: {
    include: ['src/**/*.test.{ts,tsx}'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.test.{ts,tsx}'],
      reporter: ['text', 'html', 'lcov', 'json-summary'],
      thresholds: {
        // The parsing and capture logic is the part worth guarding; the React
        // views and the service worker glue are exercised by hand for now.
        'src/lib/**': { statements: 85, branches: 60, functions: 90, lines: 85 },
      },
    },
  },
})
