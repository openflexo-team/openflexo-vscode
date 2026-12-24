#!/usr/bin/env node
// Runs the end-to-end test (VSCODE-F-3): installs all the .vsix of the repository root in a VS Code of test (its own profile and
// extensions folder), opens a copy of test/fixtures/workspace and runs test/e2e/suite inside it.
//   node test/e2e/run.js                                   downloads a VS Code of test into .vscode-test/ (cached)
//   VSCODE_EXECUTABLE=<path of a VS Code executable> node test/e2e/run.js    uses that one instead (no download)
// On Linux it needs a display (Xvnc in Jenkins).
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { runTests, downloadAndUnzipVSCode, resolveCliArgsFromVSCodeExecutablePath } = require('@vscode/test-electron');

const { ROOT, readCatalogue } = require('../../scripts/adapters');

const EXTENSIONS = ['fml-language', ...readCatalogue().adapters.map((a) => `fml-${a.name}`)];
// The version of the VS Code of test (decided with the user, see VSCODE-F-3); VSCODE_VERSION overrides it
// Pinned: a new VS Code release must not break the build on its own; raise it on purpose (VSCODE_VERSION=stable to try the latest)
const VSCODE_VERSION = process.env.VSCODE_VERSION || '1.151.0';

/**
 * @returns the .vsix of an extension at the root of the repository: the most recent one when several versions are there
 */
function vsixOf(name) {
  const found = fs.readdirSync(ROOT)
    .filter((f) => f.startsWith(`${name}-`) && f.endsWith('.vsix') && /^\d/.test(f.substring(name.length + 1)))
    .map((f) => path.join(ROOT, f))
    .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
  if (found.length === 0) throw new Error(`No ${name}-<version>.vsix at the root of the repository: package the extensions first`);
  return found[0];
}

/**
 * Removes the VS Code of test of earlier versions from the cache: each new release is unpacked into a folder of its own, and the workspace
 * of the Jenkins job is kept between builds
 */
function pruneCache(cache, executable) {
  if (!fs.existsSync(cache)) return;
  for (const entry of fs.readdirSync(cache)) {
    const dir = path.join(cache, entry);
    if (entry.startsWith('vscode-') && !path.resolve(executable).startsWith(path.resolve(dir) + path.sep)) {
      console.log(`Removing ${dir} from the cache`);
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
}

async function main() {
  const cache = path.join(ROOT, '.vscode-test');
  const executable = process.env.VSCODE_EXECUTABLE || (await downloadAndUnzipVSCode({ version: VSCODE_VERSION, cachePath: cache }));
  if (!process.env.VSCODE_EXECUTABLE) pruneCache(cache, executable);
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'fml-e2e-'));
  const userData = path.join(work, 'user');
  const extensionsDir = path.join(work, 'extensions');
  const workspace = path.join(work, 'workspace');
  fs.mkdirSync(path.join(userData, 'User'), { recursive: true });
  fs.writeFileSync(path.join(userData, 'User', 'settings.json'), JSON.stringify({
    'security.workspace.trust.enabled': false,
    'extensions.autoUpdate': false,
    'extensions.autoCheckUpdates': false
  }, null, 2));
  fs.cpSync(path.join(ROOT, 'test', 'fixtures', 'workspace'), workspace, { recursive: true });

  const [cli, ...cliArgs] = resolveCliArgsFromVSCodeExecutablePath(executable);
  for (const name of EXTENSIONS) {
    const vsix = vsixOf(name);
    console.log(`Installing ${path.basename(vsix)}`);
    const result = spawnSync(cli, [...cliArgs, '--user-data-dir', userData, '--extensions-dir', extensionsDir, '--install-extension', vsix],
      { encoding: 'utf8', shell: process.platform === 'win32' });
    if (result.status !== 0) throw new Error(`Installing ${vsix} failed: ${result.stderr || result.stdout}`);
  }

  let failed = false;
  try {
    await runTests({
      vscodeExecutablePath: executable,
      extensionDevelopmentPath: path.join(__dirname, 'host'),
      extensionTestsPath: path.join(__dirname, 'suite', 'index.js'),
      extensionTestsEnv: { FML_TEST_WORKSPACE: workspace, FML_TEST_EXTENSIONS: EXTENSIONS.join(',') },
      launchArgs: [workspace, '--user-data-dir', userData, '--extensions-dir', extensionsDir, '--disable-workspace-trust',
        '--skip-welcome', '--skip-release-notes', '--disable-gpu']
    });
  } catch (e) {
    failed = true;
    throw e;
  } finally {
    // The logs of a failed run go to build/e2e-logs/ of the repository (replaced at each run, in the workspace of the job, not in /tmp)
    const kept = path.join(ROOT, 'build', 'e2e-logs');
    fs.rmSync(kept, { recursive: true, force: true });
    if (failed && fs.existsSync(path.join(userData, 'logs'))) {
      fs.cpSync(path.join(userData, 'logs'), kept, { recursive: true });
      console.log(`Logs of VS Code kept in ${kept}`);
    }
    fs.rmSync(work, { recursive: true, force: true });
  }
}

main().catch((e) => {
  console.error(`End-to-end test failed: ${e.message || e}`);
  process.exit(1);
});
