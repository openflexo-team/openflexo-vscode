// Unit tests of the view "FML" (VSCODE-F-5): its icons and the identifiers of its nodes (node --test, no dependency)
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { iconFile, nodeIds, NATURES, BEHAVIOURS, PROPERTIES } = require('../lib/outline');

test('the icon of a nature, as FMLIconLibrary chooses it', () => {
  assert.strictEqual(iconFile({ nature: 'FlexoConcept' }), 'FlexoConcept.png');
  assert.strictEqual(iconFile({ nature: 'FlexoConcept', abstractDeclaration: true }), 'FlexoConcept-abstract.png');
  assert.strictEqual(iconFile({ nature: 'ActionScheme' }), 'ActionScheme.png');
  assert.strictEqual(iconFile({ nature: 'ActionScheme', abstractDeclaration: true, overridesDeclaration: true }), 'ActionScheme-abstract.png');
  assert.strictEqual(iconFile({ nature: 'ActionScheme', overridesDeclaration: true }), 'ActionScheme-overrides.png');
  assert.strictEqual(iconFile({ nature: 'PrimitiveRole.String', overridesDeclaration: true }), 'PrimitiveRole.String-overrides.png');
  // A role is never drawn abstract
  assert.strictEqual(iconFile({ nature: 'FlexoRole', abstractDeclaration: true }), 'FlexoRole.png');
});

test('a nature unknown to this extension falls back on a behaviour or a property', () => {
  assert.strictEqual(iconFile({ nature: 'PrimitiveRole.Short' }), 'PrimitiveRole.Unknown.png');
  assert.strictEqual(iconFile({ nature: 'FutureScheme' }), 'FlexoBehaviour.png');
  assert.strictEqual(iconFile({ nature: 'SomethingNew' }), 'FlexoProperty.png');
  assert.strictEqual(iconFile({}), 'FlexoProperty.png');
});

test('every icon exists in icons/fml, all of one size', () => {
  const dir = path.join(__dirname, '..', 'icons', 'fml');
  const expected = [];
  for (const nature of NATURES) {
    expected.push(`${nature}.png`);
    if (BEHAVIOURS.has(nature)) expected.push(`${nature}-abstract.png`, `${nature}-overrides.png`);
    if (nature === 'FlexoConcept') expected.push(`${nature}-abstract.png`);
    if (PROPERTIES.has(nature)) expected.push(`${nature}-overrides.png`);
  }
  const sizes = new Set();
  for (const file of expected) {
    const png = fs.readFileSync(path.join(dir, file));
    // Width and height of a PNG: bytes 16-23 of its IHDR chunk
    sizes.add(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`);
  }
  assert.deepStrictEqual([...sizes], ['22x18']);
});

test('identifiers of nodes, stable and unique', () => {
  const twice1 = { nature: 'ActionScheme', name: 'twice', children: [] };
  const twice2 = { nature: 'ActionScheme', name: 'twice', children: [] };
  const item = { nature: 'FlexoConcept', name: 'Item', children: [twice1, twice2] };
  const ids = nodeIds('file:///A.fml/A.fml', [item]);
  assert.strictEqual(ids.get(item), 'file:///A.fml/A.fml/FlexoConcept:Item');
  assert.strictEqual(ids.get(twice1), 'file:///A.fml/A.fml/FlexoConcept:Item/ActionScheme:twice');
  assert.strictEqual(ids.get(twice2), 'file:///A.fml/A.fml/FlexoConcept:Item/ActionScheme:twice#1');
});
