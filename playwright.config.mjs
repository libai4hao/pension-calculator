import { defineConfig } from '@playwright/test'

const channel = process.env.PLAYWRIGHT_CHANNEL || undefined

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:9082',
    channel,
    locale: 'zh-CN',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'bunx vite preview --host 127.0.0.1 --port 9082 --strictPort',
    url: 'http://127.0.0.1:9082',
    reuseExistingServer: !process.env.CI,
    timeout: 60000,
  },
})
