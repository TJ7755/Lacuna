import { execFile } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { promisify } from 'node:util';
import { expect, it } from 'vitest';

const execFileAsync = promisify(execFile);
const root = resolve(import.meta.dirname, '../../../..');

async function runCommand(
  command: string,
  args: string[],
  options: { cwd: string; env?: NodeJS.ProcessEnv; timeout?: number },
): Promise<{ status: number; stdout: string; stderr: string }> {
  try {
    const { stdout, stderr } = await execFileAsync(command, args, {
      ...options,
      encoding: 'utf8',
      maxBuffer: 20 * 1024 * 1024,
    });
    return { status: 0, stdout, stderr };
  } catch (error) {
    const err = error as { code?: number; stdout?: string; stderr?: string };
    return {
      status: typeof err.code === 'number' ? err.code : 1,
      stdout: err.stdout ?? '',
      stderr: err.stderr ?? '',
    };
  }
}

it('serves only the isolated build, refuses port reuse and separates reports', async () => {
  const directory = resolve(tmpdir(), "lacuna browser's evidence");
  const result = await runCommand(
    'bun',
    [
      '-e',
      'const { default: config } = await import(process.argv[1]); process.stdout.write(JSON.stringify({ webServer: config.webServer, outputDir: config.outputDir, reporter: config.reporter }));',
      resolve(root, 'tests/config/playwright.web.isolated.config.ts'),
    ],
    {
      cwd: root,
      env: { ...process.env, LACUNA_BROWSER_RUN_DIR: directory, PLAYWRIGHT_WEB_PORT: '4317' },
      timeout: 20_000,
    },
  );
  expect(result.status, result.stderr).toBe(0);
  const config = JSON.parse(result.stdout) as {
    webServer: { command: string; reuseExistingServer: boolean; url: string };
    outputDir: string;
    reporter: [string, { outputFile?: string; outputFolder?: string }?][];
  };
  expect(config.webServer.reuseExistingServer).toBe(false);
  expect(config.webServer.url).toBe('http://127.0.0.1:4317');
  expect(config.webServer.command).toBe('bun scripts/check-browser.mjs --preview');
  expect(config.outputDir).toBe(resolve(directory, 'test-results'));
  expect(config.reporter).toContainEqual([
    'json',
    { outputFile: resolve(directory, 'results.json') },
  ]);
});

it('builds ordinary previews and serves prebuilt CI output without silently changing port', async () => {
  const results = await Promise.all(
    ['', 'false', 'true'].map(async (prebuilt) => ({
      prebuilt,
      result: await runCommand(
        'bun',
        [
          '-e',
          'const { default: config } = await import(process.argv[1]); process.stdout.write(JSON.stringify(config.webServer));',
          resolve(root, 'tests/config/playwright.web.config.ts'),
        ],
        {
          cwd: root,
          env: {
            ...process.env,
            CI: 'true',
            // Bun parallel workers set this marker, which makes Playwright reject discovery.
            JEST_WORKER_ID: undefined,
            LACUNA_BROWSER_PREBUILT: prebuilt,
            PLAYWRIGHT_WEB_PORT: '4399',
          },
          timeout: 20_000,
        },
      ),
    })),
  );
  for (const { prebuilt, result } of results) {
    expect(result.status, result.stderr).toBe(0);
    const server = JSON.parse(result.stdout) as { command: string; reuseExistingServer: boolean };
    expect(server.command.includes('bun run build:assets &&')).toBe(prebuilt !== 'true');
    expect(server.command).toContain('vite preview --host 127.0.0.1 --port 4399 --strictPort');
    expect(server.reuseExistingServer).toBe(false);
  }
});

interface Suite {
  specs?: { file: string; line: number; column: number; title: string }[];
  suites?: Suite[];
  title: string;
}

interface Listing {
  errors: unknown[];
  config: {
    workers: number;
    fullyParallel: boolean;
    filteredProjects: { name: string }[];
  };
  suites: Suite[];
}

function cases(suites: Suite[], ancestors: string[] = []): string[] {
  return suites.flatMap((suite) => [
    ...(suite.specs ?? []).map(
      (spec) =>
        `${spec.file}:${spec.line}:${spec.column}:${[...ancestors, suite.title, spec.title].join(' > ')}`,
    ),
    ...cases(suite.suites ?? [], [...ancestors, suite.title]),
  ]);
}

// scripts/ci-browser-shards.mjs plans functional shards and verifies their inventory at run time.
it('partitions the complete local Chromium suite across the functional and isolated timing projects', async () => {
  const directory = mkdtempSync(resolve(tmpdir(), 'lacuna-browser-discovery-'));

  async function list(config: string, project: string, ...args: string[]): Promise<Listing> {
    const result = await runCommand(
      process.execPath,
      [
        resolve(root, 'node_modules/@playwright/test/cli.js'),
        'test',
        '-c',
        resolve(root, 'tests/config', config),
        '--list',
        '--reporter=json',
        `--project=${project}`,
        ...args,
      ],
      {
        cwd: directory,
        env: {
          ...process.env,
          CI: 'true',
          // Bun parallel workers set this marker, which makes Playwright reject discovery.
          JEST_WORKER_ID: undefined,
          PLAYWRIGHT_JSON_OUTPUT_FILE: '',
          PLAYWRIGHT_JSON_OUTPUT_NAME: '',
        },
        timeout: 20_000,
      },
    );
    expect(result.status, result.stderr || result.stdout).toBe(0);
    const listing = JSON.parse(result.stdout) as Listing;
    expect(listing.errors).toEqual([]);
    return listing;
  }

  try {
    const [local, functional, image, study1, study2, study3, config] = await Promise.all([
      list('playwright.web.config.ts', 'chromium'),
      list('playwright.web.ci.config.ts', 'chromium-functional'),
      list('playwright.web.ci.config.ts', 'chromium-image-performance', '--workers=1'),
      list(
        'playwright.web.ci.config.ts',
        'chromium-study-performance',
        '--workers=1',
        '--shard=1/3',
      ),
      list(
        'playwright.web.ci.config.ts',
        'chromium-study-performance',
        '--workers=1',
        '--shard=2/3',
      ),
      list(
        'playwright.web.ci.config.ts',
        'chromium-study-performance',
        '--workers=1',
        '--shard=3/3',
      ),
      runCommand(
        'bun',
        [
          '-e',
          'const { default: config } = await import(process.argv[1]); process.stdout.write(JSON.stringify(config.projects));',
          resolve(root, 'tests/config/playwright.web.ci.config.ts'),
        ],
        { cwd: root, timeout: 20_000 },
      ),
    ]);
    const study = [study1, study2, study3];
    const functionalCases = cases(functional.suites);
    const imageCases = cases(image.suites);
    const studyCases = study.flatMap(({ suites }) => cases(suites));
    const allCiCases = [...functionalCases, ...imageCases, ...studyCases];

    expect(cases(local.suites).length).toBeGreaterThan(0);
    expect(functionalCases.some((name) => name.startsWith('release-smoke.spec.ts:'))).toBe(true);
    expect(allCiCases.sort()).toEqual(cases(local.suites).sort());
    expect(new Set(allCiCases).size).toBe(allCiCases.length);
    expect(studyCases.filter((name) => name.startsWith('study-grade-load.spec.ts:'))).toHaveLength(
      5,
    );
    expect(
      studyCases.filter((name) => name.startsWith('study-session-load.spec.ts:')),
    ).toHaveLength(1);
    expect(imageCases).toHaveLength(1);
    expect(imageCases[0]).toMatch(/^study-image-advance.spec.ts:/);
    expect(
      functionalCases.every(
        (name) =>
          !name.startsWith('study-image-advance.spec.ts:') &&
          !name.startsWith('study-grade-load.spec.ts:') &&
          !name.startsWith('study-session-load.spec.ts:'),
      ),
    ).toBe(true);
    for (const shard of study) {
      expect(cases(shard.suites).length).toBeGreaterThan(0);
      expect(shard.config.workers).toBe(1);
    }
    expect(functional.config.workers).toBe(2);
    expect(functional.config.fullyParallel).toBe(true);
    expect(image.config.workers).toBe(1);
    expect(image.config.filteredProjects).toEqual([
      expect.objectContaining({ name: 'chromium-image-performance' }),
    ]);
    expect(config.status, config.stderr).toBe(0);
    const projects = JSON.parse(config.stdout) as {
      name: string;
      workers?: number;
      fullyParallel?: boolean;
    }[];
    for (const name of ['chromium-image-performance', 'chromium-study-performance']) {
      expect(projects.find((project) => project.name === name)).toMatchObject({
        workers: 1,
        fullyParallel: name === 'chromium-study-performance',
      });
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}, 90_000);
