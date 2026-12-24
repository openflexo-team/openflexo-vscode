// Unit tests of the catalogue of the adapters and of the files written from it
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { ROOT, readCatalogue } = require('../scripts/adapters');
const { codeFiles, catalogueProblems, staleFolders } = require('../scripts/make-adapters');

const catalogue = readCatalogue();

test('the files of the adapters are those that make-adapters.js writes', () => {
  // The version is set by the CI for the build only: it is not compared
  const withoutVersion = (text) => text.replace(/"version": "[^"]*"/, '');
  for (const [name, content] of codeFiles(catalogue.adapters, ROOT)) {
    assert.strictEqual(withoutVersion(fs.readFileSync(path.join(ROOT, name), 'utf8')), withoutVersion(content), `${name}: run make-adapters.js`);
  }
  for (const { name } of catalogue.adapters) assert.ok(fs.existsSync(path.join(ROOT, 'adapters', name, 'icon.png')), `${name} has no icon`);
  assert.deepStrictEqual(staleFolders(catalogue.adapters, ROOT, null), []);
});

test('an adapter of the workspace that the catalogue does not know is reported', () => {
  const small = { adapters: [{ repository: 'openflexo-json', module: 'json-ta' }], excluded: { 'xx-ta': 'template' } };
  const templates = 'openflexo-technology-adapters/xx-ta';
  assert.deepStrictEqual(catalogueProblems(small, ['openflexo-json/json-ta', templates]), []);
  assert.match(catalogueProblems(small, ['openflexo-json/json-ta', 'openflexo-new/new-ta'])[0], /new-ta is a technology adapter without extension/);
  assert.match(catalogueProblems(small, [templates])[0], /json-ta, in adapters.json, is not in the workspace/);
});

test('an adapter that is excluded gives its reason and has no entry', () => {
  for (const [module, reason] of Object.entries(catalogue.excluded)) {
    assert.ok(reason.length > 0, module);
    assert.ok(!catalogue.adapters.some((a) => a.module === module), module);
  }
});
