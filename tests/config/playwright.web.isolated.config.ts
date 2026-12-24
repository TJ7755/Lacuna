import { join } from 'node:path';
import { defineConfig } from '@playwright/test';
import ciConfig from './playwright.web.ci.config';
import webConfig from './playwright.web.config';

const directory = process.env.LACUNA_BROWSER_RUN_DIR;
if (!directory) throw new Error('Run this configuration through bun run verify:browser');
// A whole-suite run has two passes, each with its own projects and results.
const pass = process.env.LACUNA_BROWSER_PASS;
const output = pass ? join(directory, pass) : directory;
const port = process.env.PLAYWRIGHT_WEB_PORT ?? '4173';

export default defineConfig({
  ...webConfig,
  ...(pass ? { projects: ciConfig.projects } : {}),
  outputDir: join(output, 'test-results'),
  reporter: [
    ['list'],
    ['html', { outputFolder: join(output, 'report'), open: 'never' }],
    ['json', { outputFile: join(output, 'results.json') }],
  ],
  webServer: {
    ...webConfig.webServer,
    command: 'bun scripts/check-browser.mjs --preview',
    url: `http://127.0.0.1:${port}`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
