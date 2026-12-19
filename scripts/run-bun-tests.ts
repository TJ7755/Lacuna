import { mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dir, '..');

// Mirrors the project split in tests/config/vitest.config.ts.
const NODE_PATTERNS = [
  'packages/mcp-runtime/src/**/*.test.ts',
  'apps/web/src/fsrs/**/*.test.ts',
  'apps/web/src/course/**/*.test.ts',
  'apps/web/src/questions/generators/**/*.test.ts',
  'apps/ai/server/**/*.test.ts',
  'scripts/**/*.test.ts',
];

const BROWSER_STORAGE_FILES = new Set([
  'apps/web/src/course/localLessonOrder.test.ts',
  'apps/web/src/fsrs/optimise.persistence.test.ts',
]);

const BROWSER_PATTERNS = ['apps/web/src/**/*.test.ts', 'apps/web/src/**/*.test.tsx'];

const VALUE_FLAGS = new Set([
  '-t',
  '--test-name-pattern',
  '--timeout',
  '--rerun-each',
  '--seed',
  '--max-concurrency',
  '--parallel',
  '--parallel-delay',
  '--reporter',
  '--reporter-outfile',
  '--timings',
  '--shard',
]);

function collectFiles(patterns: string[]): Set<string> {
  const files = new Set<string>();
  for (const pattern of patterns) {
    const glob = new Bun.Glob(pattern);
    for (const match of glob.scanSync({ cwd: ROOT, onlyFiles: true })) {
      files.add(match.split(path.sep).join('/'));
    }
  }
  return files;
}

function normaliseFilter(raw: string): { kind: 'dir' | 'file' | 'substring'; value: string } {
  const resolved = path.resolve(ROOT, raw);
  const rel = path.relative(ROOT, resolved).split(path.sep).join('/');
  try {
    const stat = statSync(resolved);
    if (stat.isDirectory()) return { kind: 'dir', value: rel.endsWith('/') ? rel : `${rel}/` };
    if (stat.isFile()) return { kind: 'file', value: rel };
  } catch {
    // Fall through to substring matching.
  }
  return { kind: 'substring', value: raw.split(path.sep).join('/') };
}

function matchesAny(
  file: string,
  filters: { kind: 'dir' | 'file' | 'substring'; value: string }[],
): boolean {
  if (filters.length === 0) return true;
  return filters.some((filter) => {
    if (filter.kind === 'file') return file === filter.value;
    if (filter.kind === 'dir') return file.startsWith(filter.value);
    return file.includes(filter.value);
  });
}

function parseArgs(argv: string[]) {
  const filters: string[] = [];
  const passthrough: string[] = [];
  let explicitParallel = false;
  let passWithNoTests = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (arg === '--') continue;
    if (arg.startsWith('-')) {
      passthrough.push(arg);
      if (
        arg === '--parallel' ||
        arg.startsWith('--parallel=') ||
        arg === '--isolate' ||
        arg === '--no-isolate'
      ) {
        explicitParallel = true;
      }
      if (arg === '--pass-with-no-tests') passWithNoTests = true;
      if (VALUE_FLAGS.has(arg) && i + 1 < argv.length) {
        passthrough.push(argv[++i]!);
      }
    } else {
      filters.push(arg);
    }
  }

  return { filters: filters.map(normaliseFilter), passthrough, explicitParallel, passWithNoTests };
}

function runSuite(
  label: string,
  files: string[],
  extraArgs: string[],
  passthrough: string[],
  explicitParallel: boolean,
  tempDir: string,
): number {
  if (files.length === 0) return 0;
  const listFile = path.join(tempDir, `${label}.txt`);
  writeFileSync(listFile, `${files.join('\n')}\n`, 'utf8');

  const modeArgs = explicitParallel ? [] : files.length > 1 ? ['--parallel'] : ['--isolate'];
  const result = Bun.spawnSync(
    ['bun', 'test', ...modeArgs, ...extraArgs, `--files-from=${listFile}`, ...passthrough],
    { cwd: ROOT, stdin: 'inherit', stdout: 'inherit', stderr: 'inherit' },
  );
  return result.exitCode ?? 1;
}

const { filters, passthrough, explicitParallel, passWithNoTests } = parseArgs(
  process.argv.slice(2),
);

const allNode = collectFiles(NODE_PATTERNS);
for (const storageFile of BROWSER_STORAGE_FILES) allNode.delete(storageFile);

const allBrowser = collectFiles(BROWSER_PATTERNS);
for (const nodeFile of allNode) allBrowser.delete(nodeFile);

const nodeFiles = [...allNode].filter((f) => matchesAny(f, filters)).sort();
const browserFiles = [...allBrowser].filter((f) => matchesAny(f, filters)).sort();

if (nodeFiles.length === 0 && browserFiles.length === 0) {
  if (passWithNoTests) process.exit(0);
  console.error('No matching test files found.');
  process.exit(1);
}

const tempDir = mkdtempSync(path.join(tmpdir(), 'lacuna-bun-tests-'));
try {
  const nodeCode = runSuite('node', nodeFiles, [], passthrough, explicitParallel, tempDir);
  if (nodeCode !== 0) process.exit(nodeCode);

  const browserCode = runSuite(
    'browser',
    browserFiles,
    ['--environment=happy-dom', '--preload', './tests/setup.ts'],
    passthrough,
    explicitParallel,
    tempDir,
  );
  process.exit(browserCode);
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
