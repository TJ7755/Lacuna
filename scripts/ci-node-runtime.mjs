import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFile, mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const version = '24.24.0';
// From https://nodejs.org/dist/v24.24.0/SHASUMS256.txt.
const checksums = {
  'darwin-arm64': 'a729e07b7a04780eaf657544ab0a6d6c25a64a06f835cbc4caf50d9fe4126e14',
  'darwin-x64': '584e8ea7a28ae61bd74d550c23883026b6febf7c0def35588a0ff62128875272',
  'linux-arm64': 'b6f6681e3560e4d61ffbcd6686e25640624276f4b6b28015647bbeee0fb9a5a8',
  'linux-x64': 'dde10a3a9dc4b3a942ecd0aef322dd9ed3ad869eebe7988cfba8101efd6ea937',
  'win-arm64': 'e182bd1026a6811c5ef22d8380dcc0bbb78006f752ee911f830f9b418e0da22f',
  'win-x64': '97cde0e6f2bfc44422cdb37ea507ca06f257b8bd70852ee532d44684e46561fc',
};

async function download(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(20_000) });
  assert.ok(response.ok, `Node archive download returned HTTP ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

assert.equal(process.argv[2], version, 'Node version must match the pinned archive checksums');
const { GITHUB_PATH, RUNNER_TEMP, SystemRoot } = process.env;
assert.ok(GITHUB_PATH && RUNNER_TEMP, 'Expected a GitHub Actions runner');

const windows = process.platform === 'win32';
const target = `${windows ? 'win' : process.platform}-${process.arch}`;
const checksum = checksums[target];
assert.ok(checksum, `No Node archive is pinned for ${target}`);
const directoryName = `node-v${version}-${target}`;
const archiveName = `${directoryName}${windows ? '.zip' : '.tar.gz'}`;
const url = `https://nodejs.org/dist/v${version}/${archiveName}`;
const cache = path.join(RUNNER_TEMP, 'lacuna-node-archives');
const archivePath = path.join(cache, archiveName);
const digest = (archive) => createHash('sha256').update(archive).digest('hex');
const cached = await readFile(archivePath).catch((error) => {
  if (error.code !== 'ENOENT') throw error;
  return null;
});
if (cached && digest(cached) === checksum) {
  console.log(`Verified cached Node archive ${archiveName}`);
} else {
  console.log(`Downloading ${url}`);
  const archive = await download(url).catch((error) => {
    console.warn(`Node archive download failed, retrying: ${error.message}`);
    return download(url);
  });
  assert.equal(digest(archive), checksum, 'Node checksum mismatch');
  await mkdir(cache, { recursive: true });
  await writeFile(archivePath, archive);
}

// Git tar on Windows can interpret drive letters as remote hosts and cannot read ZIP files.
if (windows) assert.ok(SystemRoot, 'SystemRoot is required to locate Windows tar');
const tar = windows ? path.join(SystemRoot, 'System32', 'tar.exe') : 'tar';
const scratch = await mkdtemp(path.join(RUNNER_TEMP, 'lacuna-node-'));
execFileSync(tar, ['-xf', archivePath], { cwd: scratch, stdio: 'inherit', windowsHide: true });

const bin = path.join(scratch, directoryName, windows ? '' : 'bin');
const executable = path.join(bin, windows ? 'node.exe' : 'node');
const installed = execFileSync(executable, ['--version'], {
  encoding: 'utf8',
  windowsHide: true,
}).trim();
assert.equal(installed, `v${version}`, 'Node runtime version mismatch');
await appendFile(GITHUB_PATH, `${bin}\n`);
console.log(`Installed verified Node ${installed}`);
