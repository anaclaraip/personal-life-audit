import { availableParallelism } from 'node:os'
import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  workers: Math.max(2, Math.min(6, Math.floor(availableParallelism() / 2))),
  timeout: 60_000,
  expect: { timeout: 6_000 },
  use: { baseURL: 'http://localhost:4173', channel: 'chrome', actionTimeout: 8_000, screenshot: 'only-on-failure', locale: 'en-GB' },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1280, height: 860 }, contextOptions: { reducedMotion: 'reduce' } }, testIgnore: /phone/ },
    { name: 'phone', use: { ...devices['Pixel 7'], channel: 'chrome' }, testMatch: /phone|accessib/ },
  ],
  // Tests run against the production build, service worker included.
  webServer: [
    // Built without Supabase whatever .env says, and outside dist, so tests never touch a real account or your build.
    { command: 'npx vite build --outDir node_modules/.cache/dist-local --emptyOutDir --bypass-lock && npx vite preview --outDir node_modules/.cache/dist-local --port 4173 --strictPort --bypass-lock', url: 'http://localhost:4173', reuseExistingServer: false, timeout: 90_000,
      env: { VITE_SUPABASE_URL: '', VITE_SUPABASE_PUBLISHABLE_KEY: '' } },
    // The same app built as if Supabase were configured; account.spec.ts answers its requests.
    { command: 'npx vite build --outDir node_modules/.cache/dist-account --emptyOutDir --bypass-lock && npx vite preview --outDir node_modules/.cache/dist-account --port 4174 --strictPort --bypass-lock', url: 'http://localhost:4174', reuseExistingServer: false, timeout: 90_000,
      env: { VITE_SUPABASE_URL: 'http://localhost:4174/supabase', VITE_SUPABASE_PUBLISHABLE_KEY: 'test-key' } },
  ],
})
