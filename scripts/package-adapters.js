#!/usr/bin/env node
// Builds the .vsix of each adapter extension (adapters/<name>), after scripts/prepare.js has filled their bundle/. Its arguments are passed
// to vsce package (--pre-release).
'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const vsce = path.join(ROOT, 'node_modules', '.bin', process.platform === 'win32' ? 'vsce.cmd' : 'vsce');
const command = fs.existsSync(vsce) ? vsce : 'npx';
const prefix = fs.existsSync(vsce) ? [] : ['--yes', '@vscode/vsce'];

for (const name of fs.readdirSync(path.join(ROOT, 'adapters'))) {
  const dir = path.join(ROOT, 'adapters', name);
  if (!fs.existsSync(path.join(dir, 'bundle', 'bundle.json'))) {
    console.error(`adapters/${name} has no bundle: run node scripts/prepare.js first`);
    process.exit(1);
  }
  execFileSync(command, [...prefix, 'package', '--out', ROOT, ...process.argv.slice(2)], { cwd: dir, stdio: 'inherit', shell: process.platform === 'win32' });
}
