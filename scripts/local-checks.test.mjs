import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import {
  chmodSync,
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, describe, test } from 'node:test';
import { setTimeout } from 'node:timers/promises';

const repository = fileURLToPath(new URL('../', import.meta.url));
const pin = JSON.parse(
  readFileSync(join(repository, 'apps/relay/scripts/security-bun.json'), 'utf8'),
);

let templateDirectory;

function createTemplateFixture() {
  const directory = mkdtempSync(join(tmpdir(), 'lacuna-local-checks-template-'));
  const root = join(directory, 'repository');
  const bin = join(directory, 'bin');
  mkdirSync(bin);
  for (const path of [
    'scripts/setup.mjs',
    'scripts/verify.mjs',
    'scripts/local-checks.mjs',
    'scripts/ci-change-scope.mjs',
    'scripts/check-catalogue.mjs',
    'scripts/quick-checks.mjs',
    'apps/relay/scripts/security-bun.mjs',
    'apps/relay/scripts/security-bun.json',
    '.bun-version',
    'package.json',
    'CONTRIBUTING.md',
  ]) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    copyFileSync(join(repository, path), join(root, path));
  }
  mkdirSync(join(root, 'tooling/lacuna-ai-mcp'), { recursive: true });
  writeFileSync(join(root, 'tooling/lacuna-ai-mcp/.keep'), '');
  writeFileSync(join(root, '.gitignore'), 'artifacts/\n');
  const executable = join(bin, 'bun');
  writeFileSync(
    executable,
    `#!${process.execPath}
import { appendFileSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
const args = process.argv.slice(2);
if (args[0] === '--revision') console.log(process.env.FAKE_REVISION);
else {
  console.log('fake output');
  console.error('fake diagnostic');
  if (process.env.FAKE_CHANGE) appendFileSync(process.env.FAKE_CHANGE, '\\nchanged');
  if (process.env.FAKE_SIGNAL) process.kill(process.pid, process.env.FAKE_SIGNAL);
  if (process.env.FAKE_WAIT_FILE) {
    spawn(process.execPath, ['-e', "require('node:fs').writeFileSync(process.env.FAKE_DESCENDANT_FILE, String(process.pid)); setInterval(() => {}, 1000)"], { stdio: 'inherit' });
    writeFileSync(process.env.FAKE_WAIT_FILE, String(process.pid));
    setInterval(() => {}, 1000);
  } else if (!process.env.FAKE_FAIL_SCRIPT || args[1] === process.env.FAKE_FAIL_SCRIPT)
    process.exitCode = Number(process.env.FAKE_STATUS || 0);
}
`,
  );
  chmodSync(executable, 0o755);
  copyFileSync(executable, join(bin, 'node'));
  // Keep the executable outside the repository and use the ordinary PATH seam.
  writeFileSync(join(bin, 'package.json'), '{"type":"module"}');
  const git = (...args) =>
    execFileSync('git', args, {
      cwd: root,
      encoding: 'utf8',
      env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' },
    }).trim();
  git('init', '-q');
  git('add', '.');
  git(
    '-c',
    'user.name=CLI tests',
    '-c',
    'user.email=cli@example.invalid',
    '-c',
    'core.hooksPath=/dev/null',
    'commit',
    '-qm',
    'Fixture',
  );
  return directory;
}

function fixture(t) {
  const directory = mkdtempSync(join(tmpdir(), 'lacuna-local-checks-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  cpSync(templateDirectory, directory, { recursive: true });
  const root = join(directory, 'repository');
  const bin = join(directory, 'bin');
  const git = (...args) =>
    execFileSync('git', args, {
      cwd: root,
      encoding: 'utf8',
      env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' },
    }).trim();
  const change = (path) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), 'changed\n');
    git('add', path);
  };
  const run = async (script, args = [], env = {}) => {
    const result = await new Promise((resolve) => {
      const child = spawn(process.execPath, [join(root, 'scripts', script), ...args], {
        cwd: directory,
        env: {
          ...process.env,
          PATH: `${bin}${delimiter}${process.env.PATH}`,
          FAKE_REVISION: pin.revision,
          ...env,
        },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      let stdout = '';
      let stderr = '';
      child.stdout.setEncoding('utf8');
      child.stderr.setEncoding('utf8');
      child.stdout.on('data', (chunk) => {
        stdout += chunk;
      });
      child.stderr.on('data', (chunk) => {
        stderr += chunk;
      });
      child.on('close', (status, signal) => resolve({ status, signal, stdout, stderr }));
    });
    const match = result.stdout.match(/Evidence: (.+)/);
    const report = match ? JSON.parse(readFileSync(join(match[1], 'report.json'), 'utf8')) : null;
    return { ...result, report };
  };
  return { root, bin, run, change, git };
}

describe(
  'POSIX PATH executable fixtures',
  { skip: process.platform === 'win32', concurrency: true },
  () => {
    before(() => {
      templateDirectory = createTemplateFixture();
    });
    after(() => {
      if (templateDirectory) rmSync(templateDirectory, { recursive: true, force: true });
    });
    test('setup verifies the full revision and performs only the two frozen installs', async (t) => {
      const { run, root, git } = fixture(t);
      const result = await run('setup.mjs');
      assert.equal(result.status, 0, result.stderr);
      assert.equal(result.report.source.commit, git('rev-parse', 'HEAD'));
      const installs = result.report.commands.slice(1);
      assert.deepEqual(
        installs.map(({ cwd }) => cwd),
        ['.', 'apps/relay'],
      );
      for (const command of installs) {
        assert.deepEqual(command.args, ['install', '--frozen-lockfile']);
        assert.equal(command.exitCode, 0);
        assert.ok(command.durationMs >= 0);
        assert.match(readFileSync(command.log, 'utf8'), /fake diagnostic/);
      }
      assert.equal(readdirSync(join(root, 'artifacts/local-checks')).length, 1);
    });

    test('setup rejects an unreviewed revision before installing', async (t) => {
      const { run } = fixture(t);
      const result = await run('setup.mjs', [], { FAKE_REVISION: `${pin.version}+wrong` });
      assert.equal(result.status, 1);
      assert.match(result.stderr, /Bun revision mismatch/);
      assert.equal(result.report.commands.length, 1);
    });

    test('setup preserves command failure status and diagnostic evidence, then stops', async (t) => {
      const { run } = fixture(t);
      const result = await run('setup.mjs', [], { FAKE_STATUS: '37' });
      assert.equal(result.status, 37);
      assert.equal(result.report.commands.length, 2);
      assert.equal(result.report.commands[1].exitCode, 37);
      assert.match(result.stderr, /fake diagnostic/);
    });

    test('a failed command cannot use the outstanding-evidence exit status', async (t) => {
      const { run } = fixture(t);
      const result = await run('setup.mjs', [], { FAKE_STATUS: '2' });
      assert.equal(result.status, 1);
      assert.equal(result.report.exitCode, 1);
      assert.equal(result.report.commands.at(-1).exitCode, 2);
      assert.match(result.report.error, /failed with exit status 2/);
    });

    test('terminating the runner stops its command tree and finalises evidence', async (t) => {
      const { root, bin } = fixture(t);
      const childFile = join(root, '../child.pid');
      const descendantFile = join(root, '../descendant.pid');
      const runner = spawn(process.execPath, [join(root, 'scripts/setup.mjs')], {
        cwd: root,
        env: {
          ...process.env,
          PATH: `${bin}${delimiter}${process.env.PATH}`,
          FAKE_REVISION: pin.revision,
          FAKE_WAIT_FILE: childFile,
          FAKE_DESCENDANT_FILE: descendantFile,
        },
        stdio: 'ignore',
      });
      const exited = once(runner, 'exit', { signal: AbortSignal.timeout(10000) });
      const pids = [runner.pid];
      t.after(() => {
        for (const file of [childFile, descendantFile]) {
          if (existsSync(file)) pids.push(Number(readFileSync(file, 'utf8')));
        }
        for (const pid of pids) {
          try {
            process.kill(pid, 'SIGKILL');
          } catch (error) {
            if (error.code !== 'ESRCH') throw error;
          }
        }
      });
      for (let attempt = 0; attempt < 500 && !existsSync(descendantFile); attempt++) {
        await setTimeout(10);
      }
      assert.ok(existsSync(childFile), 'command started');
      assert.ok(existsSync(descendantFile), 'descendant started');
      const descendants = [childFile, descendantFile].map((file) =>
        Number(readFileSync(file, 'utf8')),
      );
      pids.push(...descendants);
      runner.kill('SIGTERM');
      const [code, signal] = await exited;
      assert.equal(code, 143);
      assert.equal(signal, null);
      for (const pid of descendants) {
        assert.throws(() => process.kill(pid, 0), { code: 'ESRCH' });
      }
      const directory = join(root, 'artifacts/local-checks');
      const report = JSON.parse(
        readFileSync(join(directory, readdirSync(directory)[0], 'report.json'), 'utf8'),
      );
      assert.equal(report.exitCode, 143);
      assert.equal(report.interruptedSignal, 'SIGTERM');
      assert.ok(report.completedAt);
      assert.equal(report.commands.length, 2);
    });

    test(
      'a terminated command cannot become a pass',
      { skip: process.platform === 'win32' },
      async (t) => {
        const { run } = fixture(t);
        const result = await run('setup.mjs', [], { FAKE_SIGNAL: 'SIGTERM' });
        assert.equal(result.status, 143);
        assert.equal(result.report.commands[1].signal, 'SIGTERM');
      },
    );

    test('docs-only changes run only the documentation check, even when invoked elsewhere', async (t) => {
      const { change, run } = fixture(t);
      change('docs/new.md');
      const result = await run('verify.mjs');
      assert.equal(result.status, 0, result.stderr);
      assert.equal(result.report.scope.docs_only, true);
      assert.deepEqual(
        result.report.commands.slice(1).map(({ args }) => args),
        [['run', 'docs:check']],
      );
      assert.match(result.report.source.diffSha256, /^[a-f0-9]{64}$/);
      assert.match(result.report.source.status, /docs\/new.md/);
    });

    test('base selection includes committed changes and both rename endpoints', async (t) => {
      const { change, run, git, root } = fixture(t);
      change('docs/old.md');
      git(
        '-c',
        'user.name=CLI tests',
        '-c',
        'user.email=cli@example.invalid',
        '-c',
        'core.hooksPath=/dev/null',
        'commit',
        '-qm',
        'Docs',
      );
      const base = git('rev-parse', 'HEAD');
      mkdirSync(join(root, 'apps/gaps'), { recursive: true });
      git('mv', 'docs/old.md', 'apps/gaps/renamed.md');
      git(
        '-c',
        'user.name=CLI tests',
        '-c',
        'user.email=cli@example.invalid',
        '-c',
        'core.hooksPath=/dev/null',
        'commit',
        '-qm',
        'Move',
      );
      const result = await run('verify.mjs', ['--base', base, '--plan']);
      assert.equal(result.status, 2);
      assert.ok(result.report.paths.includes('docs/old.md'));
      assert.ok(result.report.paths.includes('apps/gaps/renamed.md'));
      assert.equal(result.report.scope.sites, true);
      assert.equal(result.report.scope.app, false);
      assert.equal(result.report.commands.length, 1);
    });

    test('lint-scoped changes plan the same unused-code checks as CI, immediately after lint', async (t) => {
      const { change, run } = fixture(t);
      change('apps/gaps/src/main.ts');
      const result = await run('verify.mjs', ['--plan']);
      assert.equal(result.status, 2, result.stderr);
      assert.equal(result.report.scope.lint, true);
      assert.equal(result.report.scope.app, false);
      const lintIndex = result.report.plan.findIndex(({ args }) => args[1] === 'lint');
      assert.deepEqual(
        result.report.plan.slice(lintIndex, lintIndex + 2),
        ['lint', 'knip'].map((script) => ({
          command: 'bun',
          args: ['run', script],
          cwd: '.',
        })),
      );
      assert.equal(result.report.commands.length, 1);
    });

    for (const [path, site, spec] of [
      ['apps/gaps/index.html', '--gaps', 'gaps-standalone.spec.ts'],
      ['apps/library/index.html', '--library', 'library-standalone.spec.ts'],
      ['tests/e2e/gaps-worker-migration.spec.ts', '--gaps', 'gaps-worker-migration.spec.ts'],
      ['tests/e2e/library-topic-preview.spec.ts', '--library', 'library-topic-preview.spec.ts'],
    ]) {
      test(`${path} runs the affected standalone browser suite`, async (t) => {
        const { change, run } = fixture(t);
        change(path);
        const result = await run('verify.mjs');
        assert.equal(result.status, 0, result.stderr);
        const checks = result.report.commands.filter(({ args }) => args[1] === 'verify:browser');
        assert.equal(checks.length, 1);
        assert.ok(checks[0].args.includes(site));
        assert.ok(checks[0].args.includes(spec));
      });
    }

    test('unknown changes and explicit full mode select all required checks and expose native gaps', async (t) => {
      const { change, run } = fixture(t);
      change('unknown/new.txt');
      const automatic = await run('verify.mjs', ['--plan']);
      const full = await run('verify.mjs', ['--full', '--plan']);
      assert.equal(automatic.status, 2);
      assert.deepEqual(automatic.report.plan, full.report.plan);
      for (const [cwd, required] of [
        [
          '.',
          [
            'typecheck',
            'lint',
            'knip',
            'test:ci:unit',
            'test:coverage',
            'test:coverage:recovery',
            'test:coverage:risk',
            'build:assets',
            'release:scenario',
            'perf:check',
            'test:e2e:web',
          ],
        ],
        ['apps/relay', ['typecheck', 'lint', 'test']],
        ['tooling/lacuna-ai-mcp', ['typecheck', 'lint', 'test', 'build']],
      ]) {
        const scripts = full.report.plan
          .filter((step) => step.cwd === cwd && step.command === 'bun' && step.args[0] === 'run')
          .map((step) => step.args[1]);
        for (const script of required) assert.ok(scripts.includes(script), cwd + ' ' + script);
      }
      assert.ok(full.report.outstanding.some((entry) => /Windows|linux|darwin/.test(entry)));
      assert.ok(full.report.outstanding.some((entry) => /not executed/.test(entry)));
    });

    test('full execution records completed commands but cannot pass outstanding native checks', async (t) => {
      const { run } = fixture(t);
      const result = await run('verify.mjs', ['--full']);
      assert.equal(result.status, 2, result.stderr);
      assert.equal(result.report.commands.length, result.report.plan.length + 1);
      assert.ok(result.report.commands.every(({ exitCode }) => exitCode === 0));
      assert.ok(result.report.outstanding.length > 0);
      const browser = result.report.commands.find(({ args }) => args[1] === 'test:e2e:web');
      assert.deepEqual(browser.env, { CI: 'true' });
      const lintIndex = result.report.commands.findIndex(({ args }) => args[1] === 'lint');
      assert.deepEqual(
        result.report.commands.slice(lintIndex, lintIndex + 2).map(({ args }) => args),
        ['lint', 'knip'].map((script) => ['run', script]),
      );
    });

    test('lint and unused-code failures preserve their status and stop subsequent checks', async (t) => {
      const { change, run } = fixture(t);
      change('apps/gaps/src/main.ts');
      const scripts = ['lint', 'knip'];
      for (const [index, script] of scripts.entries()) {
        const result = await run('verify.mjs', [], { FAKE_FAIL_SCRIPT: script, FAKE_STATUS: '23' });
        assert.equal(result.status, 23, script);
        const lintIndex = result.report.commands.findIndex(({ args }) => args[1] === 'lint');
        assert.deepEqual(
          result.report.commands.slice(lintIndex).map(({ args }) => args),
          scripts.slice(0, index + 1).map((selected) => ['run', selected]),
        );
        assert.equal(result.report.commands.at(-1).exitCode, 23);
        assert.match(result.report.error, /failed with exit status 23/);
      }
    });

    test('a selected verification check preserves its failure status and stops', async (t) => {
      const { change, run } = fixture(t);
      change('docs/new.md');
      const result = await run('verify.mjs', [], { FAKE_STATUS: '23' });
      assert.equal(result.status, 23);
      assert.deepEqual(result.report.commands.at(-1).args, ['run', 'docs:check']);
    });

    test('untracked source and changes during checks invalidate evidence', async (t) => {
      const { root, run, change } = fixture(t);
      writeFileSync(join(root, 'new.txt'), 'untracked');
      const untracked = await run('setup.mjs');
      assert.equal(untracked.status, 1);
      assert.match(untracked.stderr, /Stage new files/);
      assert.equal(untracked.report.commands.length, 0);
      change('new.txt');
      const changed = await run('setup.mjs', [], { FAKE_CHANGE: join(root, 'CONTRIBUTING.md') });
      assert.equal(changed.status, 1);
      assert.match(changed.stderr, /Source changed/);
    });

    for (const [path, expected, absent] of [
      ['apps/web/src/course/new.ts', 'typecheck:web', 'typecheck:electron'],
      ['apps/ai/server/new.ts', 'typecheck:server', 'typecheck:web'],
      ['apps/desktop/new.ts', 'typecheck:electron', 'typecheck:server'],
    ]) {
      test(`quick feedback selects the owner of ${path} and remains incomplete`, async (t) => {
        const { change, run } = fixture(t);
        change(path);
        const result = await run('verify.mjs', ['--quick']);
        assert.equal(result.status, 2, result.stderr);
        assert.equal(result.report.mode, 'quick');
        assert.equal(result.report.validationComplete, false);
        assert.equal(result.report.broadFallback, false);
        assert.ok(result.report.commands.some(({ args }) => args[1] === expected));
        assert.ok(!result.report.commands.some(({ args }) => args[1] === absent));
        assert.ok(
          result.report.commands.some(
            ({ args }) => args.includes('related') && args.includes(path),
          ),
        );
        assert.ok(
          result.report.outstanding.some((item) =>
            /full validation remains outstanding/.test(item),
          ),
        );
        assert.ok(result.report.commands.every(({ exitCode }) => exitCode === 0));
        assert.deepEqual(result.report.source, result.report.sourceAfter);
      });
    }

    test('mixed docs and scripts never send documentation to the Node test runner', async (t) => {
      const { change, run } = fixture(t);
      change('docs/new.md');
      change('scripts/other.mjs');
      const result = await run('verify.mjs', ['--quick', '--plan']);
      assert.equal(result.status, 2, result.stderr);
      const tests = result.report.plan.find(({ command }) => command === 'node');
      assert.deepEqual(tests.args, [
        '--test',
        '--test-concurrency=1',
        'scripts/local-checks.test.mjs',
      ]);
      assert.ok(result.report.plan.some(({ args }) => args[1] === 'docs:check'));
    });

    test('broad quick fallback retains changed Node tests and script companion tests', async (t) => {
      const { change, run, root } = fixture(t);
      change('scripts/changed.test.mjs');
      change('scripts/companion.mjs');
      change('scripts/companion.test.mjs');
      const manifest = join(root, 'package.json');
      writeFileSync(manifest, `${readFileSync(manifest, 'utf8')}\n`);
      const result = await run('verify.mjs', ['--quick', '--plan']);
      assert.equal(result.status, 2, result.stderr);
      assert.equal(result.report.broadFallback, true);
      const tests = result.report.plan.find(({ command }) => command === 'node');
      for (const path of [
        'scripts/local-checks.test.mjs',
        'scripts/changed.test.mjs',
        'scripts/companion.test.mjs',
      ])
        assert.ok(tests.args.includes(path), path);
    });

    test('quick mode preserves failures rather than reporting incomplete success', async (t) => {
      const { change, run } = fixture(t);
      change('apps/web/src/course/new.ts');
      const result = await run('verify.mjs', ['--quick'], {
        FAKE_FAIL_SCRIPT: 'typecheck:web',
        FAKE_STATUS: '37',
      });
      assert.equal(result.status, 37);
      assert.equal(result.report.validationComplete, false);
      assert.equal(result.report.commands.at(-1).exitCode, 37);
    });

    test('quick selection combines committed renames with dirty deletions and changes', async (t) => {
      const { change, run, git, root } = fixture(t);
      change('apps/web/src/course/old.ts');
      change('apps/ai/server/deleted.ts');
      const commit = () =>
        git(
          '-c',
          'user.name=CLI tests',
          '-c',
          'user.email=cli@example.invalid',
          '-c',
          'core.hooksPath=/dev/null',
          'commit',
          '-qam',
          'Candidate',
        );
      commit();
      const base = git('rev-parse', 'HEAD');
      git('mv', 'apps/web/src/course/old.ts', 'apps/web/src/course/new.ts');
      commit();
      rmSync(join(root, 'apps/ai/server/deleted.ts'));
      change('apps/desktop/dirty.ts');
      const result = await run('verify.mjs', ['--quick', '--base', base, '--plan']);
      assert.equal(result.status, 2, result.stderr);
      for (const path of [
        'apps/web/src/course/old.ts',
        'apps/web/src/course/new.ts',
        'apps/ai/server/deleted.ts',
        'apps/desktop/dirty.ts',
      ])
        assert.ok(result.report.paths.includes(path));
      for (const script of [
        'typecheck:web',
        'typecheck:server',
        'typecheck:electron',
        'test:ci:unit',
      ]) {
        assert.ok(
          result.report.plan.some(({ args }) => args[1] === script),
          script,
        );
      }
      const lint = result.report.plan.find(
        ({ args }) => args[0] === 'lint' && args.includes('--no-script'),
      );
      assert.ok(lint.args.includes('apps/web/src/course/new.ts'));
      assert.ok(!lint.args.includes('apps/ai/server/deleted.ts'));
      assert.equal(result.report.commands.length, 1);
    });

    test('unknown quick paths fall back broadly; docs feedback still cannot certify a full pass', async (t) => {
      const { change, run } = fixture(t);
      change('docs/new.md');
      const docs = await run('verify.mjs', ['--quick']);
      assert.equal(docs.status, 2);
      assert.deepEqual(
        docs.report.plan.map(({ args }) => args),
        [['run', 'docs:check']],
      );
      change('unknown/new.txt');
      const unknown = await run('verify.mjs', ['--quick', '--plan']);
      assert.equal(unknown.status, 2);
      assert.equal(unknown.report.broadFallback, true);
      for (const script of ['lint', 'typecheck', 'test:ci:unit']) {
        assert.ok(unknown.report.plan.some(({ args }) => args[1] === script));
      }
      assert.ok(!unknown.report.plan.some(({ args }) => args[1] === 'test:e2e:web'));
    });

    test('invalid options and invalid base revisions fail rather than silently selecting checks', async (t) => {
      const { run } = fixture(t);
      for (const args of [
        ['--unknown'],
        ['--base'],
        ['--base', 'missing-commit'],
        ['--quick', '--full'],
      ]) {
        const result = await run('verify.mjs', args);
        assert.equal(result.status, 1);
        assert.equal(result.report.commands.length, 1);
        assert.equal(result.report.plan, undefined);
      }
    });
  },
);
