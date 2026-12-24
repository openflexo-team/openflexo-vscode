// The catalogue of the technology adapters (adapters.json at the root), read by the scripts and the tests.
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const REQUIRED = ['name', 'label', 'uses', 'modelSlot', 'type', 'icon'];

/**
 * @returns {{ adapters: object[], excluded: object }} the adapters, module and repository filled in, and the modules left out with the reason
 */
function readCatalogue(file = path.join(ROOT, 'adapters.json')) {
  const { adapters, excluded } = JSON.parse(fs.readFileSync(file, 'utf8'));
  const seen = new Set();
  for (const adapter of adapters) {
    const missing = REQUIRED.filter((key) => !adapter[key]);
    if (missing.length > 0) throw new Error(`adapters.json: ${adapter.name || JSON.stringify(adapter)} has no ${missing.join(', ')}`);
    // Part of the identifier of an extension, and of a Java module name in Eclipse
    if (!/^[a-z][a-z0-9]*$/.test(adapter.name)) throw new Error(`adapters.json: the name "${adapter.name}" must be lower-case letters and digits`);
    // Written as they are in XML, JSON, Markdown and JavaScript
    for (const key of ['label', 'uses']) {
      if (!/^[A-Za-z0-9][A-Za-z0-9 .+\/-]*$/.test(adapter[key])) throw new Error(`adapters.json: ${key} of ${adapter.name}: letters, digits, spaces and . + / - only`);
    }
    if (seen.has(adapter.name)) throw new Error(`adapters.json: ${adapter.name} is there twice`);
    seen.add(adapter.name);
  }
  return {
    adapters: adapters.map((a) => ({ module: `${a.name}-ta`, repository: `openflexo-${a.name}`, ...a })),
    excluded: excluded || {}
  };
}

/** @returns the class name without its package */
function simpleName(qualifiedName) {
  return qualifiedName.substring(qualifiedName.lastIndexOf('.') + 1);
}

module.exports = { ROOT, readCatalogue, simpleName };
