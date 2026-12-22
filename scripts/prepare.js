#!/usr/bin/env node
// Fills, before packaging, what the extensions embed (VSCODE-F-2, VSCODE-F-1):
//   server/fml-lsp/                 the distribution of the FML language server (fml-lsp.json, bin/, lib/), CORE-F-38
//   adapters/<name>/bundle/         the bundle of each technology adapter (bundle.json, lib/), BUILD-F-10
//   syntaxes/fml.tmLanguage.json, language-configuration.json   from editor/ of the distribution
//   adapters/<name>/LICENSE         a copy of the licence of the repository
//   build/lsp-bundles/              the bundle zips themselves, as published (scripts/ci.sh copies them to the download server)
//
//   node scripts/prepare.js [--version 3.0-SNAPSHOT]          from Artifactory (maven.openflexo.org, anonymous read)
//   node scripts/prepare.js --from-local <GIT-3.0 directory>   from local builds: installDist of fml-lsp, lspBundle of each adapter
//
// The archives are unzipped with the tool of the system (unzip, or tar), and every jar is checked against the SHA-256 of its manifest.
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const REPOSITORY = 'https://maven.openflexo.org/artifactory';
// adapter folder -> [repository of the adapter, module]
const ADAPTERS = {
  json: ['openflexo-json', 'json-ta'],
  csv: ['openflexo-csv', 'csv-ta'],
  docx: ['openflexo-docx', 'docx-ta'],
  owl: ['openflexo-owl', 'owl-ta']
};

function parseArguments(argv) {
  const options = { version: '3.0-SNAPSHOT', fromLocal: null };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--version') options.version = argv[++i];
    else if (argv[i] === '--from-local') options.fromLocal = path.resolve(argv[++i]);
    else throw new Error(`Unknown argument ${argv[i]}. Usage: prepare.js [--version <v>] [--from-local <GIT-3.0 directory>]`);
  }
  return options;
}

async function fetchText(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return response.text();
}

/**
 * @returns the URL of an artifact of org.openflexo:<module>:<version> with a classifier, the latest snapshot for a -SNAPSHOT version
 */
async function artifactUrl(module, version, classifier) {
  const snapshot = version.endsWith('-SNAPSHOT');
  const dir = `${REPOSITORY}/${snapshot ? 'openflexo-snapshot' : 'openflexo-release'}/org/openflexo/${module}/${version}`;
  if (!snapshot) return `${dir}/${module}-${version}-${classifier}.zip`;
  const metadata = await fetchText(`${dir}/maven-metadata.xml`);
  for (const block of metadata.match(/<snapshotVersion>[\s\S]*?<\/snapshotVersion>/g) || []) {
    const c = /<classifier>(.*?)<\/classifier>/.exec(block);
    const e = /<extension>(.*?)<\/extension>/.exec(block);
    const v = /<value>(.*?)<\/value>/.exec(block);
    if (c && c[1] === classifier && e && e[1] === 'zip' && v) return `${dir}/${module}-${v[1]}-${classifier}.zip`;
  }
  throw new Error(`No ${classifier} zip for org.openflexo:${module}:${version} on ${REPOSITORY}`);
}

async function download(url, file) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  fs.writeFileSync(file, Buffer.from(await response.arrayBuffer()));
}

/**
 * Unzips with the first tool of the system that can: unzip; the jar of a JDK (the Jenkins agent has a JDK but no unzip, and its GNU tar
 * does not read zip archives); bsdtar (macOS, Windows); python3. Node has no zip reader of its own.
 */
function unzip(zip, dir) {
  fs.mkdirSync(dir, { recursive: true });
  const javaHome = process.env.JAVA_HOME;
  const jar = javaHome ? path.join(javaHome, 'bin', process.platform === 'win32' ? 'jar.exe' : 'jar') : 'jar';
  const tools = [
    ['unzip', ['-q', '-o', zip, '-d', dir], {}],
    [jar, ['xf', path.resolve(zip)], { cwd: dir }],
    ['tar', ['-xf', zip, '-C', dir], {}],
    ['python3', ['-m', 'zipfile', '-e', zip, dir], {}]
  ];
  const failures = [];
  for (const [command, args, options] of tools) {
    try {
      execFileSync(command, args, { stdio: 'pipe', ...options });
      return;
    } catch (e) {
      failures.push(`${command}: ${e.code === 'ENOENT' ? 'not found' : (e.stderr || e.message).toString().split('\n')[0]}`);
    }
  }
  throw new Error(`Cannot unzip ${zip}: ${failures.join('; ')}`);
}

function sha256(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

/**
 * Every jar listed by the manifest exists and has its SHA-256, and lib/ holds no other jar
 */
function check(dir, manifestName) {
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, manifestName), 'utf8'));
  for (const jar of manifest.jars) {
    const file = path.join(dir, jar.file);
    if (!fs.existsSync(file)) throw new Error(`${manifestName} of ${dir} lists ${jar.file}, which is missing`);
    if (sha256(file) !== jar.sha256) throw new Error(`${file} does not have the SHA-256 of ${manifestName}`);
  }
  const listed = new Set(manifest.jars.map((j) => path.basename(j.file)));
  const extra = fs.readdirSync(path.join(dir, 'lib')).filter((f) => !listed.has(f));
  if (extra.length > 0) throw new Error(`${dir}/lib holds jars that ${manifestName} does not list: ${extra.join(', ')}`);
  return manifest;
}

function replaceDir(from, to) {
  fs.rmSync(to, { recursive: true, force: true });
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.cpSync(from, to, { recursive: true });
}

async function prepareServer(options, work) {
  const target = path.join(ROOT, 'server', 'fml-lsp');
  if (options.fromLocal) {
    const installed = path.join(options.fromLocal, 'openflexo-core', 'fml-lsp', 'build', 'install', 'fml-lsp');
    if (!fs.existsSync(path.join(installed, 'fml-lsp.json'))) {
      throw new Error(`${installed} has no fml-lsp.json: run gradle :openflexo-core:fml-lsp:installDist from openflexo-dev`);
    }
    replaceDir(installed, target);
  } else {
    const url = await artifactUrl('fml-lsp', options.version, 'dist');
    const zip = path.join(work, 'fml-lsp-dist.zip');
    console.log(`Downloading ${url}`);
    await download(url, zip);
    const unzipped = path.join(work, 'fml-lsp');
    unzip(zip, unzipped);
    // The zip has one root folder, fml-lsp-<version>/
    const roots = fs.readdirSync(unzipped);
    if (roots.length !== 1) throw new Error(`The distribution of fml-lsp should hold one folder, it holds ${roots.join(', ')}`);
    replaceDir(path.join(unzipped, roots[0]), target);
  }
  const manifest = check(target, 'fml-lsp.json');
  copyEditorFiles(target);
  console.log(`server/fml-lsp: fml-lsp ${manifest.version}, ${manifest.jars.length} jars checked`);
}

/**
 * The colouring grammar and the editing rules of FML, the same for every editor: editor/ of the distribution of the server
 */
function copyEditorFiles(server) {
  for (const [name, to] of [['fml.tmLanguage.json', 'syntaxes/fml.tmLanguage.json'], ['language-configuration.json', 'language-configuration.json']]) {
    const file = path.join(server, 'editor', name);
    if (!fs.existsSync(file)) throw new Error(`${file} is missing: this distribution of fml-lsp is too old`);
    fs.mkdirSync(path.dirname(path.join(ROOT, to)), { recursive: true });
    fs.copyFileSync(file, path.join(ROOT, to));
  }
}

async function prepareAdapter(name, options, work) {
  const [repository, module] = ADAPTERS[name];
  const target = path.join(ROOT, 'adapters', name, 'bundle');
  const zip = path.join(work, `${module}-lsp-bundle.zip`);
  if (options.fromLocal) {
    const dir = path.join(options.fromLocal, repository, module, 'build', 'distributions');
    const found = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('-lsp-bundle.zip')) : [];
    if (found.length !== 1) throw new Error(`${dir} should hold one -lsp-bundle.zip (gradle :${repository}:${module}:lspBundle from openflexo-dev)`);
    fs.copyFileSync(path.join(dir, found[0]), zip);
  } else {
    const url = await artifactUrl(module, options.version, 'lsp-bundle');
    console.log(`Downloading ${url}`);
    await download(url, zip);
  }
  fs.rmSync(target, { recursive: true, force: true });
  unzip(zip, target);
  const manifest = check(target, 'bundle.json');
  const kept = path.join(ROOT, 'build', 'lsp-bundles');
  fs.mkdirSync(kept, { recursive: true });
  fs.copyFileSync(zip, path.join(kept, `${manifest.name}-${manifest.version}-lsp-bundle.zip`));
  fs.copyFileSync(path.join(ROOT, 'LICENSE'), path.join(ROOT, 'adapters', name, 'LICENSE'));
  console.log(`adapters/${name}/bundle: ${manifest.name} ${manifest.version}, ${manifest.jars.length} jars checked`);
}

async function main() {
  const options = parseArguments(process.argv.slice(2));
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'fml-prepare-'));
  // Only the bundles of this run: the publication copies the whole folder
  fs.rmSync(path.join(ROOT, 'build', 'lsp-bundles'), { recursive: true, force: true });
  try {
    await prepareServer(options, work);
    for (const name of Object.keys(ADAPTERS)) {
      await prepareAdapter(name, options, work);
    }
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

main().catch((e) => {
  console.error(`prepare.js: ${e.message}`);
  process.exit(1);
});
