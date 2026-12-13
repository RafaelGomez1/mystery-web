/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  devtools: {
    // Remove this `apply` property to enable devtools for build as well
    apply: 'serve',
  },
  plugins: [react()],
  // Only the app's own entry: by default the dep scan crawls every .html under the root, which pulls in the
  // standalone mockups in docs/ (one imports `three` from a CDN importmap) and any .claude/worktrees checkouts.
  optimizeDeps: { entries: ['index.html'] },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: false,
    include: ['src/**/*.test.{ts,tsx}'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.d.ts', 'src/**/*.test.{ts,tsx}', 'src/test/**', 'src/main.tsx', 'src/preview/**'],
      reporter: ['text-summary', 'text', 'html'],
      thresholds: { lines: 90, statements: 90, branches: 85 },
    },
  },
})
