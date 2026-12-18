// The classpath and the command line of the FML language server (VSCODE-F-1, VSCODE-F-2): the server distribution described by its
// manifest fml-lsp.json (CORE-F-38), then the bundles of the technology adapters described by their bundle.json (BUILD-F-10).
// Pure functions of the files they are given: no VS Code API here, so that they are tested with node --test.
'use strict';

const fs = require('fs');
const path = require('path');

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

/**
 * @returns the manifest of the server distribution in serverDir, with the absolute path of each jar
 */
function readServer(serverDir) {
  const manifestFile = path.join(serverDir, 'fml-lsp.json');
  if (!fs.existsSync(manifestFile)) {
    throw new Error(`No server manifest: ${manifestFile} is missing`);
  }
  const manifest = readJson(manifestFile);
  return { ...manifest, dir: serverDir, jars: manifest.jars.map((jar) => ({ ...jar, path: path.join(serverDir, jar.file) })) };
}

/**
 * @returns the bundle of an adapter in bundleDir (bundle.json and lib/), with the absolute path of each jar
 */
function readBundle(bundleDir, source) {
  const manifestFile = path.join(bundleDir, 'bundle.json');
  if (!fs.existsSync(manifestFile)) {
    throw new Error(`Not a bundle of a technology adapter: ${manifestFile} is missing`);
  }
  const manifest = readJson(manifestFile);
  return {
    ...manifest,
    dir: bundleDir,
    source: source || bundleDir,
    jars: manifest.jars.map((jar) => ({ ...jar, path: path.join(bundleDir, jar.file) }))
  };
}

/**
 * @returns "group:name" of Maven coordinates "group:name:version" (null when they are unknown)
 */
function moduleOf(coordinates) {
  if (!coordinates) return null;
  const parts = coordinates.split(':');
  return parts.length >= 2 ? `${parts[0]}:${parts[1]}` : null;
}

function versionOf(coordinates) {
  if (!coordinates) return null;
  const parts = coordinates.split(':');
  return parts.length >= 3 ? parts.slice(2).join(':') : null;
}

/**
 * Compares two versions: numeric parts numerically, others as text; a version with a qualifier (1.2-SNAPSHOT, 1.2-rc1) is lower than
 * the same version without (1.2)
 * @returns a negative number, zero or a positive number, as a is lower than, equal to or higher than b
 */
function compareVersions(a, b) {
  // Case ignored; Final, GA and RELEASE name a release, as the bare version does (1.0.0.Final = 1.0.0)
  const split = (v) => String(v).toLowerCase().split(/[.\-+_]/).filter((p) => p !== 'final' && p !== 'ga' && p !== 'release');
  const pa = split(a);
  const pb = split(b);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = pa[i];
    const y = pb[i];
    if (x === undefined || y === undefined) {
      // The one that goes on: a number goes higher (1.2.1 > 1.2), a qualifier lower (1.2-SNAPSHOT < 1.2)
      const rest = x === undefined ? y : x;
      const sign = /^\d+$/.test(rest) ? 1 : -1;
      return x === undefined ? -sign : sign;
    }
    const nx = /^\d+$/.test(x);
    const ny = /^\d+$/.test(y);
    if (nx && ny) {
      const d = Number(x) - Number(y);
      if (d !== 0) return d;
    } else if (nx !== ny) {
      return nx ? 1 : -1;
    } else if (x !== y) {
      return x < y ? -1 : 1;
    }
  }
  return 0;
}

/**
 * The jars of the classpath: those of the server first, then those of the bundles. A module that the server has is left out of a bundle;
 * a module present in several bundles is kept once, in its highest version (G3: BUILD-F-11 aligns the versions at the source).
 * @returns {{ jars: string[], warnings: string[] }}
 */
function assembleClasspath(server, bundles) {
  const warnings = [];
  const entries = [];
  const byModule = new Map();
  for (const jar of server.jars) {
    const entry = { path: jar.path, coordinates: jar.coordinates, from: 'the server' };
    entries.push(entry);
    const module = moduleOf(jar.coordinates);
    if (module) byModule.set(module, entry);
  }
  for (const bundle of bundles) {
    for (const jar of bundle.jars) {
      const module = moduleOf(jar.coordinates);
      const existing = module ? byModule.get(module) : null;
      if (!existing) {
        const entry = { path: jar.path, coordinates: jar.coordinates, from: bundle.name };
        entries.push(entry);
        if (module) byModule.set(module, entry);
      } else if (existing.from === 'the server') {
        if (versionOf(existing.coordinates) !== versionOf(jar.coordinates)) {
          warnings.push(`${module}: ${bundle.name} brings ${versionOf(jar.coordinates)}, the server has ${versionOf(existing.coordinates)} (kept)`);
        }
      } else if (versionOf(existing.coordinates) !== versionOf(jar.coordinates)) {
        const keepNew = compareVersions(versionOf(jar.coordinates), versionOf(existing.coordinates)) > 0;
        const kept = keepNew ? jar.coordinates : existing.coordinates;
        warnings.push(`${module} is in ${existing.from} (${versionOf(existing.coordinates)}) and ${bundle.name} (${versionOf(jar.coordinates)}): ${versionOf(kept)} kept`);
        if (keepNew) {
          existing.path = jar.path;
          existing.coordinates = jar.coordinates;
          existing.from = bundle.name;
        }
      }
    }
  }
  return { jars: entries.map((e) => e.path), warnings };
}

/**
 * @returns a warning for each bundle built for another OpenFlexo version than the server: it is loaded all the same (the snapshots of one
 * line differ only in time), but a failure of the adapter may come from there
 */
function versionWarnings(server, bundles) {
  if (!server.openflexoVersion) return [];
  return bundles
    .filter((b) => b.openflexoVersion && b.openflexoVersion !== server.openflexoVersion)
    .map((b) => `${b.name} was built for OpenFlexo ${b.openflexoVersion}, the server is ${server.openflexoVersion} (loaded all the same)`);
}

/**
 * @returns the size in megabytes of a heap written as for -Xmx (512m, 2g, 1024k), null when it cannot be read
 */
function heapMegabytes(value) {
  const m = /^(\d+)([kKmMgG]?)$/.exec(String(value || '').trim());
  if (!m) return null;
  const n = Number(m[1]);
  switch (m[2].toLowerCase()) {
    case 'g': return n * 1024;
    case 'm': return n;
    case 'k': return Math.ceil(n / 1024);
    default: return Math.ceil(n / (1024 * 1024));
  }
}

/**
 * The JVM options of the server: those of its manifest, with a -Xmx raised to the largest heap advised by a bundle, then those of the
 * user (fml.server.vmArgs), which come last and so win
 */
function jvmOptions(server, bundles, userVmArgs) {
  const options = [...(server.jvmOptions || [])];
  const advised = bundles.map((b) => heapMegabytes(b.heap)).filter((h) => h !== null);
  if (advised.length > 0) {
    const largest = Math.max(...advised);
    const index = options.findIndex((o) => o.startsWith('-Xmx'));
    const current = index >= 0 ? heapMegabytes(options[index].substring(4)) : null;
    if (current === null || largest > current) {
      const option = `-Xmx${largest}m`;
      if (index >= 0) options[index] = option;
      else options.push(option);
    }
  }
  return [...options, ...(userVmArgs || [])];
}

/**
 * Quotes an argument for a Java argument file: inside quotes, a backslash starts an escape, so a Windows path has its backslashes doubled
 */
function quoteArgument(arg) {
  if (!/[\s"'\\#]/.test(arg)) return arg;
  return '"' + arg.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
}

/**
 * @returns the content of the Java argument file that starts the server over stdio: JVM options, classpath, main class
 */
function argumentFile(options, classpathJars, mainClass, delimiter) {
  const args = [...options, '-cp', classpathJars.join(delimiter || path.delimiter), mainClass, '--stdio'];
  return args.map(quoteArgument).join('\n') + '\n';
}

module.exports = {
  readServer,
  readBundle,
  moduleOf,
  compareVersions,
  assembleClasspath,
  versionWarnings,
  heapMegabytes,
  jvmOptions,
  quoteArgument,
  argumentFile
};
