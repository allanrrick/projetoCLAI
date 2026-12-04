import { defineConfig } from '@playwright/test'
import base from './playwright.config'

const apiTarget = process.env.CLAI_E2E_API_TARGET
if (!apiTarget || !['http://127.0.0.1:8081', 'http://localhost:8081'].includes(apiTarget)) {
  throw new Error('Informe CLAI_E2E_API_TARGET apontando para o backend isolado na porta 8081.')
}

export default defineConfig({
  testDir: './tests',
  testMatch: 'real.spec.ts',
  workers: 1,
  timeout: 240000,
  expect: { timeout: 10000 },
  outputDir: './test-results/real',
  reporter: 'list',
  use: { ...base.use, baseURL: 'http://127.0.0.1:5174' },
  webServer: {
    command: 'npm run dev -- --port 5174 --strictPort',
    url: 'http://127.0.0.1:5174',
    env: { API_TARGET: apiTarget },
    reuseExistingServer: false,
  },
})
