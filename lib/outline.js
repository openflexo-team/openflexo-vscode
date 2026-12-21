// The view "FML" (VSCODE-F-5): which icon of OpenFlexo shows a node of the request fml/outline of the server, and the identifiers of the
// nodes (no dependency on vscode, unit-tested by node --test). The icons are icons/fml/<nature>[-abstract|-overrides].png, built by
// scripts/MakeFMLIcons.java with the rules of FMLIconLibrary.iconForObject.
'use strict';

const BEHAVIOURS = new Set(['CreationScheme', 'ActionScheme', 'DeletionScheme', 'SynchronizationScheme', 'CloningScheme', 'NavigationScheme',
  'EventListener', 'FlexoBehaviour']);
const PROPERTIES = new Set(['ModelSlot', 'PrimitiveRole.String', 'PrimitiveRole.Date', 'PrimitiveRole.Integer', 'PrimitiveRole.Long',
  'PrimitiveRole.Float', 'PrimitiveRole.Double', 'PrimitiveRole.Boolean', 'PrimitiveRole.Unknown', 'FlexoConceptInstanceRole', 'FMLVariable',
  'FlexoRole', 'ExpressionProperty', 'GetProperty', 'AbstractProperty', 'FlexoProperty']);
const OTHERS = new Set(['VirtualModel', 'FlexoConcept', 'FlexoEnum', 'FlexoEnumValue', 'FlexoEvent']);

/** The natures that have an icon of their own */
const NATURES = new Set([...BEHAVIOURS, ...PROPERTIES, ...OTHERS]);

/**
 * @param node a node of fml/outline: { name, nature, abstractDeclaration, overridesDeclaration, detail, range, selectionRange, children }
 * @returns the file name of its icon in icons/fml, as FMLIconLibrary.iconForObject chooses it: a concept may be abstract; a behaviour is
 * abstract, else overrides another one, else plain; a property may override another one. A nature unknown to this version of the extension
 * (a newer server) gets the icon of a behaviour or of a property, after its name
 */
function iconFile(node) {
  let nature = node && node.nature ? node.nature : 'FlexoProperty';
  if (!NATURES.has(nature)) {
    if (nature.startsWith('PrimitiveRole.')) nature = 'PrimitiveRole.Unknown';
    else if (/Scheme$|Behaviour$|Listener$/.test(nature)) nature = 'FlexoBehaviour';
    else nature = 'FlexoProperty';
  }
  let suffix = '';
  if (BEHAVIOURS.has(nature)) suffix = node.abstractDeclaration ? '-abstract' : node.overridesDeclaration ? '-overrides' : '';
  else if (nature === 'FlexoConcept') suffix = node.abstractDeclaration ? '-abstract' : '';
  else if (PROPERTIES.has(nature)) suffix = node.overridesDeclaration ? '-overrides' : '';
  return `${nature}${suffix}.png`;
}

/**
 * The identifiers of the nodes of an outline, stable from one analysis to the next (so that VS Code keeps what the user expanded or
 * collapsed): the path of natures and names from the root, numbered when two siblings share them
 * @returns a Map from node to identifier
 */
function nodeIds(uri, nodes) {
  const ids = new Map();
  const visit = (children, parentId) => {
    const seen = new Map();
    for (const node of children || []) {
      const key = `${node.nature}:${node.name}`;
      const count = seen.get(key) || 0;
      seen.set(key, count + 1);
      const id = `${parentId}/${key}${count ? `#${count}` : ''}`;
      ids.set(node, id);
      visit(node.children, id);
    }
  };
  visit(nodes, uri);
  return ids;
}

module.exports = { iconFile, nodeIds, NATURES, BEHAVIOURS, PROPERTIES };
