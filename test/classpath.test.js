// Unit tests of the classpath and of the Java detection (node --test, no dependency)
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const cp = require('../lib/classpath');
const { parseSpecificationVersion, javaCandidates } = require('../lib/java');

function jar(coordinates, dir = '/s') {
  const name = coordinates.split(':')[1] + '-' + coordinates.split(':')[2] + '.jar';
  return { file: `lib/${name}`, coordinates, path: `${dir}/lib/${name}` };
}

const server = {
  mainClass: 'org.openflexo.foundation.lsp.FMLLanguageServerLauncher',
  jvmOptions: ['-Xmx512m', '-Djava.awt.headless=true'],
  jars: [jar('org.openflexo:fml-lsp:3.0-SNAPSHOT'), jar('org.slf4j:slf4j-api:2.0.20')]
};

test('versions compare numerically, a qualifier is lower', () => {
  assert.ok(cp.compareVersions('2.0.20', '2.0.17') > 0);
  assert.ok(cp.compareVersions('2.0.9', '2.0.17') < 0);
  assert.ok(cp.compareVersions('1.2', '1.2.1') < 0);
  assert.ok(cp.compareVersions('1.2-SNAPSHOT', '1.2') < 0);
  assert.ok(cp.compareVersions('2.22', '2.12.4') > 0);
  assert.strictEqual(cp.compareVersions('3.0-SNAPSHOT', '3.0-SNAPSHOT'), 0);
  assert.strictEqual(cp.compareVersions('1.0.0.Final', '1.0.0'), 0);
  assert.strictEqual(cp.compareVersions('1.2-RC1', '1.2-rc1'), 0);
});

test('the server comes first, then the bundles', () => {
  const json = { name: 'json-ta', jars: [jar('org.openflexo:json-ta:3.0-SNAPSHOT', '/j'), jar('com.fasterxml.jackson.core:jackson-core:2.22.4', '/j')] };
  const result = cp.assembleClasspath(server, [json]);
  assert.deepStrictEqual(result.jars, ['/s/lib/fml-lsp-3.0-SNAPSHOT.jar', '/s/lib/slf4j-api-2.0.20.jar', '/j/lib/json-ta-3.0-SNAPSHOT.jar', '/j/lib/jackson-core-2.22.4.jar']);
  assert.deepStrictEqual(result.warnings, []);
});

test('a module in two bundles is kept once, in its highest version, with a warning', () => {
  const owl = { name: 'owl-ta', jars: [jar('org.openflexo:flexo-ontology:3.0-SNAPSHOT', '/o'), jar('org.slf4j:jcl-over-slf4j:2.0.17', '/o')] };
  const docx = { name: 'docx-ta', jars: [jar('org.slf4j:jcl-over-slf4j:2.0.18', '/d')] };
  const csv = { name: 'csv-ta', jars: [jar('org.openflexo:flexo-ontology:3.0-SNAPSHOT', '/c')] };
  const result = cp.assembleClasspath(server, [owl, docx, csv]);
  assert.deepStrictEqual(result.jars.slice(2), ['/o/lib/flexo-ontology-3.0-SNAPSHOT.jar', '/d/lib/jcl-over-slf4j-2.0.18.jar']);
  // the same version twice is not worth a warning
  assert.strictEqual(result.warnings.length, 1);
  assert.match(result.warnings[0], /jcl-over-slf4j.*2\.0\.18 kept/);
});

test('a module the server has is left out of a bundle', () => {
  const opcua = { name: 'opc-ua-ta', jars: [jar('org.slf4j:slf4j-api:2.0.21', '/u'), jar('org.openflexo:opc-ua-ta:3.0-SNAPSHOT', '/u')] };
  const result = cp.assembleClasspath(server, [opcua]);
  assert.deepStrictEqual(result.jars.slice(2), ['/u/lib/opc-ua-ta-3.0-SNAPSHOT.jar']);
  assert.match(result.warnings[0], /slf4j-api: opc-ua-ta brings 2\.0\.21, the server has 2\.0\.20 \(kept\)/);
});

test('a bundle built for another OpenFlexo version gives a warning', () => {
  const s = { ...server, openflexoVersion: '3.0-SNAPSHOT' };
  assert.deepStrictEqual(cp.versionWarnings(s, [{ name: 'a', openflexoVersion: '3.0-SNAPSHOT' }]), []);
  assert.match(cp.versionWarnings(s, [{ name: 'b', openflexoVersion: '3.1-SNAPSHOT' }])[0], /b was built for OpenFlexo 3\.1-SNAPSHOT/);
});

test('the heap follows the largest advice of the bundles, the user options come last', () => {
  assert.strictEqual(cp.heapMegabytes('2g'), 2048);
  assert.strictEqual(cp.heapMegabytes('512m'), 512);
  assert.strictEqual(cp.heapMegabytes('oops'), null);
  assert.deepStrictEqual(cp.jvmOptions(server, [{ heap: '1g' }, { heap: '768m' }, {}], ['-Xmx3g']),
    ['-Xmx1024m', '-Djava.awt.headless=true', '-Xmx3g']);
  assert.deepStrictEqual(cp.jvmOptions(server, [{ heap: '256m' }], []), ['-Xmx512m', '-Djava.awt.headless=true']);
});

test('the argument file quotes what needs it', () => {
  assert.strictEqual(cp.quoteArgument('-Xmx512m'), '-Xmx512m');
  assert.strictEqual(cp.quoteArgument('C:\\Program Files\\x.jar'), '"C:\\\\Program Files\\\\x.jar"');
  const content = cp.argumentFile(['-Xmx512m'], ['/a/x.jar', '/b c/y.jar'], 'Main', ':');
  assert.strictEqual(content, '-Xmx512m\n-cp\n"/a/x.jar:/b c/y.jar"\nMain\n--stdio\n');
});

test('manifests are read with absolute jar paths', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fml-test-'));
  fs.writeFileSync(path.join(dir, 'bundle.json'), JSON.stringify({ name: 'json-ta', version: '3.0-SNAPSHOT', jars: [{ file: 'lib/a.jar', coordinates: 'g:a:1' }] }));
  const bundle = cp.readBundle(dir, 'test');
  assert.strictEqual(bundle.jars[0].path, path.join(dir, 'lib', 'a.jar'));
  assert.throws(() => cp.readServer(dir), /fml-lsp\.json is missing/);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('the Java version is read from java.specification.version', () => {
  assert.strictEqual(parseSpecificationVersion('    java.specification.version = 17\n'), 17);
  assert.strictEqual(parseSpecificationVersion('java.specification.version = 1.8'), 8);
  assert.strictEqual(parseSpecificationVersion('openjdk version "21"'), null);
});

test('Java is looked for in the setting, then JAVA_HOME, then the PATH', () => {
  const sources = javaCandidates('/opt/jdk', { JAVA_HOME: '/usr/jdk' }).map((c) => c.source);
  assert.deepStrictEqual(sources, ['the setting fml.java.home', 'JAVA_HOME', 'the PATH']);
  assert.deepStrictEqual(javaCandidates('', {}).map((c) => c.source), ['the PATH']);
});
