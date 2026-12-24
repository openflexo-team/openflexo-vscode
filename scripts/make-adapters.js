#!/usr/bin/env node
// Writes, from the catalogue adapters.json, what describes each technology adapter in the two editors. The files are committed.
//   here                adapters/<name>/ (package.json, README.md, .vscodeignore, icon.png), the table of README.md
//   openflexo-eclipse   the plug-in and the feature of each adapter, pom.xml, site/category.xml, adapters.properties (read by Prepare.java),
//                       the manifest of the tests, the table of README.md
//   website             the adapters of downloads-server/downloads.js, when that repository is there (then run its
//                       scripts/stamp_downloads_page.py)
//
//   node scripts/make-adapters.js <GIT-3.0 directory>            writes the files; an icon only when it is missing (needs a JDK 17)
//   node scripts/make-adapters.js <GIT-3.0 directory> --check    writes nothing: fails when a file is not up to date, or when a technology
//                                                                adapter of the workspace is neither in the catalogue nor excluded from it
'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { ROOT, readCatalogue, simpleName } = require('./adapters');

const SERVICE = 'src/main/resources/META-INF/services/org.openflexo.foundation.technologyadapter.TechnologyAdapter';
const ECLIPSE = 'org.openflexo.eclipse.fml';
// The parts of Eclipse that are not adapters: org.openflexo.eclipse.fml.feature, org.openflexo.eclipse.fml.tests
const ADAPTER_MODULE = new RegExp(`^ *<module>(?:plugins|features)/${ECLIPSE.replace(/\./g, '\\.')}\\.(?!feature<)[a-z0-9]+(?:\\.feature)?</module>\\n`, 'gm');
const ADAPTER_CATEGORY = new RegExp(`^ *<feature id="${ECLIPSE.replace(/\./g, '\\.')}\\.[a-z0-9]+\\.feature"[^]*?</feature>\\n`, 'gm');
const ADAPTER_REQUIRED = new RegExp(`^ ${ECLIPSE.replace(/\./g, '\\.')}\\.[a-z0-9]+,\\n`, 'gm');

const json = (value) => JSON.stringify(value, null, 2) + '\n';

/** Replaces the consecutive blocks that a pattern finds by a text; there must be some, all together */
function replaceBlocks(text, pattern, replacement, file) {
  const found = [...text.matchAll(pattern)];
  if (found.length === 0) throw new Error(`${file}: no place found for the adapters`);
  const start = found[0].index;
  const last = found[found.length - 1];
  const end = last.index + last[0].length;
  if (found.map((m) => m[0]).join('') !== text.substring(start, end)) throw new Error(`${file}: the adapters are not all together`);
  return text.substring(0, start) + replacement + text.substring(end);
}

function replaceTable(text, table, file) {
  const pattern = /(<!-- adapters:begin[^>]*-->\n)[^]*?(<!-- adapters:end -->)/;
  if (!pattern.test(text)) throw new Error(`${file}: no <!-- adapters:begin --> and <!-- adapters:end -->`);
  return text.replace(pattern, (_, begin, end) => `${begin}\n${table}\n${end}`);
}

/** @returns the files of this repository: path relative to its root -> content */
function codeFiles(adapters, root) {
  const files = new Map();
  const main = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  for (const a of adapters) {
    const dir = `adapters/${a.name}`;
    const what = `${a.uses} (${simpleName(a.modelSlot)})`;
    files.set(`${dir}/package.json`, json({
      name: `fml-${a.name}`,
      displayName: `FML ${a.label} (OpenFlexo)`,
      description: `The ${a.label} technology adapter for the OpenFlexo FML language server: FML units that use ${what} are analysed`,
      icon: 'icon.png',
      version: main.version,
      publisher: main.publisher,
      license: main.license,
      repository: main.repository,
      bugs: main.bugs,
      engines: main.engines,
      categories: main.categories,
      extensionKind: ['workspace'],
      extensionDependencies: [`${main.publisher}.${main.name}`],
      contributes: { fmlTechnologyAdapters: [{ id: a.module, bundle: './bundle' }] }
    }));
    files.set(`${dir}/README.md`, `# FML ${a.label} (OpenFlexo)

The ${a.label} technology adapter of OpenFlexo for the FML language server of the extension **FML (OpenFlexo)**
(\`openflexo.fml-language\`), which it requires.

With it installed and enabled, the FML units that \`use\` ${what} are analysed: their roles, behaviours and types of that
technology resolve, instead of being reported as unresolved. Disabling it (for a workspace, or everywhere) removes the adapter; the
FML language server restarts by itself.

The extension holds no code: only the bundle of jars of the adapter (\`bundle/\`, built by the build of OpenFlexo, \`BUILD-F-10\`), which
the FML extension adds to the classpath of its server.
`);
    files.set(`${dir}/.vscodeignore`, '.vscodeignore\n*.vsix\n');
  }
  const table = ['| Extension | For the units that use |', '|---|---|',
    ...adapters.map((a) => `| **FML ${a.label}** (\`openflexo.fml-${a.name}\`) | ${a.uses} |`), ''].join('\n');
  files.set('README.md', replaceTable(fs.readFileSync(path.join(root, 'README.md'), 'utf8'), table, 'README.md'));
  return files;
}

/** @returns the files of openflexo-eclipse: path relative to its root -> content */
function eclipseFiles(adapters, root) {
  const files = new Map();
  const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
  const snapshot = /<artifactId>openflexo-eclipse<\/artifactId>\s*<version>([^<]+)<\/version>/.exec(read('pom.xml'))[1];
  const version = snapshot.replace('-SNAPSHOT', '');
  const pom = (artifact, packaging) => `<?xml version="1.0" encoding="UTF-8"?>
<project xmlns="http://maven.apache.org/POM/4.0.0">
  <modelVersion>4.0.0</modelVersion>
  <parent>
    <groupId>org.openflexo.eclipse</groupId>
    <artifactId>openflexo-eclipse</artifactId>
    <version>${snapshot}</version>
    <relativePath>../../pom.xml</relativePath>
  </parent>
  <artifactId>${artifact}</artifactId>
  <packaging>${packaging}</packaging>
</project>
`;
  for (const a of adapters) {
    const id = `${ECLIPSE}.${a.name}`;
    files.set(`plugins/${id}/META-INF/MANIFEST.MF`, `Manifest-Version: 1.0
Bundle-ManifestVersion: 2
Bundle-Name: FML ${a.label} (OpenFlexo)
Bundle-SymbolicName: ${id};singleton:=true
Bundle-Version: ${version}.qualifier
Bundle-Vendor: OpenFlexo
Automatic-Module-Name: ${id}
Require-Bundle: ${ECLIPSE}
Eclipse-BundleShape: dir
`);
    files.set(`plugins/${id}/build.properties`, 'bin.includes = META-INF/,plugin.xml,bundle/\n');
    files.set(`plugins/${id}/plugin.xml`, `<?xml version="1.0" encoding="UTF-8"?>
<?eclipse version="3.4"?>
<plugin>
  <extension point="${ECLIPSE}.technologyAdapters">
    <adapter bundle="bundle"/>
  </extension>
</plugin>
`);
    files.set(`plugins/${id}/pom.xml`, pom(id, 'eclipse-plugin'));
    files.set(`features/${id}.feature/build.properties`, 'bin.includes = feature.xml\n');
    files.set(`features/${id}.feature/feature.xml`, `<?xml version="1.0" encoding="UTF-8"?>
<feature id="${id}.feature" label="FML ${a.label} (OpenFlexo)" version="${version}.qualifier" provider-name="OpenFlexo">
  <description>The ${a.label} technology adapter for the FML language server: the FML units that use ${a.uses} (${simpleName(a.modelSlot)}) are analysed.</description>
  <license url="https://joinup.ec.europa.eu/collection/eupl/eupl-text-eupl-12">EUPL-1.1+ or GPL-3.0-or-later</license>
  <requires>
    <import feature="${ECLIPSE}.feature" version="${version}" match="compatible"/>
  </requires>
  <plugin id="${id}" version="0.0.0"/>
</feature>
`);
    files.set(`features/${id}.feature/pom.xml`, pom(`${id}.feature`, 'eclipse-feature'));
  }
  files.set('adapters.properties', '# Written by scripts/make-adapters.js of openflexo-vscode from its adapters.json: do not edit.\n'
    + '# name of the plug-in = repository/module of the adapter, in the order of the catalogue\n'
    + adapters.map((a) => `${a.name}=${a.repository}/${a.module}\n`).join(''));
  files.set('pom.xml', replaceBlocks(read('pom.xml'), ADAPTER_MODULE, adapters.map((a) =>
    `    <module>plugins/${ECLIPSE}.${a.name}</module>\n    <module>features/${ECLIPSE}.${a.name}.feature</module>\n`).join(''), 'pom.xml'));
  files.set('site/category.xml', replaceBlocks(read('site/category.xml'), ADAPTER_CATEGORY, adapters.map((a) =>
    `  <feature id="${ECLIPSE}.${a.name}.feature" version="0.0.0">\n    <category name="openflexo"/>\n  </feature>\n`).join(''), 'site/category.xml'));
  const tests = `tests/${ECLIPSE}.tests/META-INF/MANIFEST.MF`;
  files.set(tests, replaceBlocks(read(tests), ADAPTER_REQUIRED, adapters.map((a) => ` ${ECLIPSE}.${a.name},\n`).join(''), tests));
  const table = ['| Feature | For the units that use |', '|---|---|',
    ...adapters.map((a) => `| **FML ${a.label}** | ${a.uses} |`), ''].join('\n');
  files.set('README.md', replaceTable(read('README.md'), table, 'README.md of openflexo-eclipse'));
  return files;
}

/** @returns the files of website: the packages of FML for VS Code on the page of the download server */
function websiteFiles(adapters, root) {
  const file = 'downloads-server/downloads.js';
  const text = fs.readFileSync(path.join(root, file), 'utf8');
  const pattern = /(^ *\/\/ adapters:begin[^\n]*\n)[^]*?(^ *\/\/ adapters:end$)/m;
  if (!pattern.test(text)) throw new Error(`${file} of website: no // adapters:begin and // adapters:end`);
  const lines = adapters.map((a) =>
    `            {name: 'FML ${a.label}', match: /^fml-${a.name}-/, hint: 'Technology adapter for ${a.uses}'},\n`).join('');
  return new Map([[file, text.replace(pattern, (_, begin, end) => begin + lines + end)]]);
}

/**
 * @returns the folders of adapters that the catalogue does not name (removed or renamed): to delete by hand. One that only holds ignored files
 * (its bundle), as a pull leaves it, does not count
 */
function staleFolders(adapters, codeRoot, eclipseRoot) {
  const names = new Set(adapters.map((a) => a.name));
  const list = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => fs.statSync(path.join(dir, f)).isDirectory()) : []);
  const stale = list(path.join(codeRoot, 'adapters')).filter((n) => !names.has(n) && fs.existsSync(path.join(codeRoot, 'adapters', n, 'package.json')))
    .map((n) => path.join(codeRoot, 'adapters', n));
  if (eclipseRoot) {
    const adapterOf = new RegExp(`^${ECLIPSE.replace(/\./g, '\\.')}\\.([a-z0-9]+)(\\.feature)?$`);
    for (const folder of ['plugins', 'features']) {
      for (const n of list(path.join(eclipseRoot, folder))) {
        const m = adapterOf.exec(n);
        if (m && m[1] !== 'feature' && !names.has(m[1]) && fs.existsSync(path.join(eclipseRoot, folder, n, 'pom.xml'))) stale.push(path.join(eclipseRoot, folder, n));
      }
    }
  }
  return stale;
}

/** @returns the technology adapters of the workspace, as repository/module: the *-ta modules that register one */
function workspaceAdapters(workspace) {
  const found = [];
  for (const repository of fs.readdirSync(workspace)) {
    const dir = path.join(workspace, repository);
    if (!fs.existsSync(path.join(dir, '.git'))) continue;
    for (const module of fs.readdirSync(dir)) {
      if (module.endsWith('-ta') && fs.existsSync(path.join(dir, module, SERVICE))) found.push(`${repository}/${module}`);
    }
  }
  return found;
}

/** @returns what is wrong between the catalogue and the adapters of the workspace */
function catalogueProblems(catalogue, present) {
  const problems = [];
  const known = new Set(catalogue.adapters.map((a) => `${a.repository}/${a.module}`));
  for (const adapter of present) {
    const module = adapter.split('/')[1];
    if (!known.has(adapter) && !catalogue.excluded[module]) {
      problems.push(`${adapter} is a technology adapter without extension: add it to adapters.json (or to "excluded", with the reason)`);
    }
  }
  for (const adapter of known) {
    if (!present.includes(adapter)) problems.push(`${adapter}, in adapters.json, is not in the workspace`);
  }
  return problems;
}

function main() {
  const args = process.argv.slice(2);
  const checking = args.includes('--check');
  const [workspaceArg, ...others] = args.filter((a) => a !== '--check');
  if (!workspaceArg || others.length > 0) throw new Error('Usage: make-adapters.js <GIT-3.0 directory> [--check]');
  const workspace = path.resolve(workspaceArg);
  const eclipseRoot = path.join(workspace, 'openflexo-eclipse');
  if (!fs.existsSync(path.join(eclipseRoot, 'pom.xml'))) throw new Error(`${workspace} has no openflexo-eclipse`);

  const catalogue = readCatalogue();
  const { adapters } = catalogue;
  const problems = catalogueProblems(catalogue, workspaceAdapters(workspace));
  problems.push(...staleFolders(adapters, ROOT, eclipseRoot).map((dir) => `${dir} is not in adapters.json: delete it`));

  let changed = 0;
  const targets = [[ROOT, codeFiles(adapters, ROOT)], [eclipseRoot, eclipseFiles(adapters, eclipseRoot)]];
  const websiteRoot = path.join(workspace, 'website');
  if (fs.existsSync(path.join(websiteRoot, 'downloads-server'))) targets.push([websiteRoot, websiteFiles(adapters, websiteRoot)]);
  for (const [root, files] of targets) {
    for (const [name, content] of files) {
      const file = path.join(root, name);
      if (fs.existsSync(file) && fs.readFileSync(file, 'utf8') === content) continue;
      if (checking) {
        problems.push(`${file} is not up to date`);
        continue;
      }
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, content);
      changed++;
    }
  }
  const withoutIcon = adapters.filter((a) => !fs.existsSync(path.join(ROOT, 'adapters', a.name, 'icon.png')));
  if (checking) {
    problems.push(...withoutIcon.map((a) => `adapters/${a.name}/icon.png is missing`));
  } else if (withoutIcon.length > 0) {
    execFileSync('java', [path.join(__dirname, 'MakeIcons.java'), workspace, ...withoutIcon.map((a) => `${a.name}=${a.icon}`)], { stdio: 'inherit' });
  }

  if (problems.length > 0) {
    problems.forEach((p) => console.error(p));
    throw new Error(`${problems.length} problem(s)${checking ? ': run it without --check, then review the changes' : `; ${changed} files were written`}`);
  }
  console.log(checking ? `${adapters.length} adapters, all files up to date` : `${adapters.length} adapters, ${changed} files written`);
}

module.exports = { codeFiles, catalogueProblems, staleFolders };

if (require.main === module) {
  try {
    main();
  } catch (e) {
    console.error(`make-adapters.js: ${e.message}`);
    process.exit(1);
  }
}
